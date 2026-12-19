"use server";
import { revalidatePath } from "next/cache";
import { requireAgent, supabaseAdmin } from "@/lib/supabase-server";
import { isStaging } from "@/lib/staging";
import { canText, toE164 } from "@/lib/texting";
import { deliver } from "@/lib/outbound";
import { ensureClientLogin } from "@/lib/client-logins";
import { firstName, inviteEmail, inviteText, plainText, shortAddress, STOP_FOOTER } from "@/lib/sms";
import { PORTAL_LINK } from "@/lib/text-context";

export type InviteResult = {
  contactId: string; name: string;
  channel: "text" | "email" | "none"; status: "sent" | "test" | "ready" | "skipped";
  detail: string;
  mailto?: string;
};
export type InviteState = { results: InviteResult[]; at?: string } | null;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// One tap on a deal: every client on it gets their own sign-in link, to their own phone or email.
// - Text when they've opted in (and texting is connected); otherwise an email Zack sends from his
//   own mail app (nothing paid, nothing sent behind his back).
// - Anyone missing a phone and email, or sharing one with another client, is skipped and flagged.
// - On the test site no logins are made and nothing leaves; the results show what would happen.
export async function inviteDealClients(_prev: InviteState, form: FormData): Promise<InviteState> {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const dealId = String(form.get("deal_id") ?? "");
  const { data: deal } = await sb.from("deals")
    .select("id, address, status, deal_clients(contact_id, contacts(id, name, phone, email, sms_opted_in_at, sms_opted_out_at))")
    .eq("id", dealId).single();
  if (!deal) return { results: [] };

  type C = { id: string; name: string; phone: string | null; email: string | null; sms_opted_in_at: string | null; sms_opted_out_at: string | null };
  const clients = (deal.deal_clients as unknown as { contacts: C | null }[]).map((d) => d.contacts).filter((c): c is C => !!c);
  const staging = isStaging();
  const admin = !staging && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseAdmin() : null;
  const address = shortAddress(deal.address);
  const phonesUsed = new Map<string, string>();
  const emailsUsed = new Map<string, string>();
  const results: InviteResult[] = [];

  for (const c of clients) {
    const first = firstName(c.name);
    const e164 = toE164(c.phone ?? "");
    const mail = (c.email ?? "").trim().toLowerCase();
    const phoneOk = !!e164 && !phonesUsed.has(e164);
    const emailOk = EMAIL.test(mail) && !emailsUsed.has(mail);
    const r: InviteResult = { contactId: c.id, name: c.name, channel: "none", status: "skipped", detail: "" };

    if (!e164 && !EMAIL.test(mail)) {
      r.detail = "No mobile number or email on file. Add one to their contact card, then tap Invite again.";
    } else if (!phoneOk && !emailOk) {
      const other = (e164 && phonesUsed.get(e164)) || emailsUsed.get(mail);
      r.detail = `Uses the same phone or email as ${other}. Each person needs their own number or email to get their own sign-in.`;
    } else {
      const textable = phoneOk && canText(c);
      if (!textable && !emailOk) {
        r.detail = c.sms_opted_out_at
          ? "Texted STOP earlier and has no email on file. Add an email, or ask them to text START."
          : `Hasn't opted in to texts yet and has no email on file. They can sign up at ${PORTAL_LINK}/text-signup, or add an email.`;
      } else {
        // Their own login first, so the link works the moment they open it.
        let loginNote = "";
        if (staging) loginNote = "Test site: no login made and nothing sent.";
        else if (!admin) { r.detail = "The live site is missing its server key, so sign-ins can't be made yet."; }
        else {
          const login = await ensureClientLogin(admin, c.id, phoneOk ? e164 : null, emailOk ? mail : null);
          if ("error" in login) r.detail = login.error;
        }

        if (!r.detail) {
          let texted = false;
          if (textable) {
            let body = plainText(inviteText(first, address, PORTAL_LINK));
            const { count } = await sb.from("messages").select("id", { count: "exact", head: true }).eq("contact_id", c.id).eq("direction", "out");
            if (!count) body = `${body}\n${STOP_FOOTER}`;
            const sent = await deliver(sb, c, body);
            if ("error" in sent) {
              loginNote = sent.error === "Texting isn't connected yet" ? "Texting isn't approved yet." : sent.error ?? "";
            } else {
              await sb.from("messages").insert({ contact_id: c.id, direction: "out", body, twilio_sid: sent.sid, status: sent.status, approved_by_agent: true });
              texted = true;
              r.channel = "text";
              r.status = staging ? "test" : "sent";
              r.detail = staging ? `${loginNote} Would text ${c.phone}.` : `Texted ${c.phone}.`;
            }
          }
          if (!texted && emailOk) {
            const e = inviteEmail(first, address, PORTAL_LINK, mail);
            r.channel = "email";
            r.status = staging ? "test" : "ready";
            r.mailto = `mailto:${encodeURIComponent(mail)}?subject=${encodeURIComponent(e.subject)}&body=${encodeURIComponent(e.body)}`;
            const why = textable ? "" : phoneOk ? (c.sms_opted_out_at ? "Texted STOP earlier. " : "Not opted in to texts yet. ") : "";
            r.detail = `${loginNote ? `${loginNote} ` : ""}${why}Email ready for ${mail}. Tap Email to send it from your mail app.`;
          } else if (!texted) {
            r.detail = `${loginNote} No email on file to fall back to.`.trim();
          }
        }
      }
    }
    if (e164 && phoneOk) phonesUsed.set(e164, c.name);
    if (emailOk) emailsUsed.set(mail, c.name);
    results.push(r);
    await sb.from("client_invites").insert({ deal_id: dealId, contact_id: c.id, channel: r.channel, status: r.status, detail: r.detail.slice(0, 500) });
  }
  revalidatePath("/console/deals");
  return { results, at: new Date().toISOString() };
}
