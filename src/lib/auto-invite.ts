import type { SupabaseClient } from "@supabase/supabase-js";
import { deliver } from "@/lib/outbound";
import { ensureClientLogin } from "@/lib/client-logins";
import { toE164 } from "@/lib/texting";
import { firstName, inviteText, pageInviteText, plainText, shortAddress, STOP_FOOTER } from "@/lib/sms";
import { PORTAL_LINK } from "@/lib/text-context";

// Zack's pick, Dec 22 (deal clients) and Dec 23 (everyone): when someone replies YES, they get their sign-in link
// right away, the same text as tapping Invite on the deal, so Zack's part ends at sending the
// sign-up link from his own phone. It answers their own YES, so it goes out any day, Sundays
// included (Sunday holds are for texts Zack starts). Sent once per person: a later YES (after a
// STOP, say) doesn't send it again, and anyone Zack already invited is skipped.
// `db` must be the service-key client (the Twilio webhook's).
export async function autoInviteOnOptIn(db: SupabaseClient, contactId: string): Promise<string> {
  const { data: c } = await db.from("contacts")
    .select("id, name, phone, sms_opted_in_at, sms_opted_out_at")
    .eq("id", contactId).maybeSingle();
  if (!c) return "no contact";

  const { data: links } = await db.from("deal_clients")
    .select("deal_id, deals!inner(id, address, kind, status, created_at)")
    .eq("contact_id", contactId).eq("deals.status", "active");
  type D = { id: string; address: string | null; kind: string; status: string; created_at: string };
  const deals = (links ?? []).map((l) => l.deals as unknown as D).filter(Boolean);
  // Dec 23 (Zack: "If someone texts the page, they should absolutely get a page"): people with no
  // active deal get their sign-in link too, to the same dashboard in its not-started state.

  const { count: invited } = await db.from("client_invites")
    .select("id", { count: "exact", head: true }).eq("contact_id", contactId).eq("status", "sent");
  const e164 = toE164(c.phone ?? "");
  // Already invited, but this YES may come from a new number: their sign-in follows it.
  if (invited) { if (e164) await ensureClientLogin(db, c.id, e164, null); return "already invited"; }
  if (!e164) return "no mobile number";

  // Name the home with a real street address (a sale before a purchase still searching).
  const real = deals.filter((d) => /\d/.test(d.address ?? "")).sort((a, b) => (a.kind === b.kind ? a.created_at.localeCompare(b.created_at) : a.kind === "sell" ? -1 : 1));
  const deal: D | null = real[0] ?? deals[0] ?? null;
  const address = real.length && deal ? shortAddress(deal.address) : "your home search";
  // An invite with no deal is filed as a page invite (deal_id empty, purpose "homes").
  const inviteRow = deal ? { deal_id: deal.id } : { deal_id: null, purpose: "homes" };

  const login = await ensureClientLogin(db, c.id, e164, null);
  if ("error" in login) {
    await db.from("client_invites").insert({ ...inviteRow, contact_id: c.id, channel: "none", status: "skipped", detail: `Automatic invite after YES: ${login.error}`.slice(0, 500) });
    return login.error;
  }

  let body = plainText(deal ? inviteText(firstName(c.name), address, PORTAL_LINK) : pageInviteText(firstName(c.name), PORTAL_LINK));
  const { count: sentBefore } = await db.from("messages").select("id", { count: "exact", head: true }).eq("contact_id", c.id).eq("direction", "out");
  if (!sentBefore) body = `${body}\n${STOP_FOOTER}`;
  const sent = await deliver(db, c, body);
  if ("error" in sent) {
    await db.from("client_invites").insert({ ...inviteRow, contact_id: c.id, channel: "text", status: "skipped", detail: `Automatic invite after YES didn't send: ${sent.error}`.slice(0, 500) });
    return sent.error ?? "not sent";
  }
  await db.from("messages").insert({ contact_id: c.id, direction: "out", body, twilio_sid: sent.sid, status: sent.status, approved_by_agent: true });
  await db.from("client_invites").insert({ ...inviteRow, contact_id: c.id, channel: "text", status: sent.status === "test" ? "test" : "sent", detail: `Texted ${c.phone} automatically after they replied YES.` });
  return "sent";
}
