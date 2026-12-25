import twilio from "twilio";
import { supabaseAdmin } from "@/lib/supabase-server";
import { isStart, isStop } from "@/lib/texting";
import { autoInviteOnOptIn } from "@/lib/auto-invite";

// Twilio calls this for incoming texts and delivery updates. Requests are checked against
// Twilio's signature so nobody else can post here.
export async function POST(req: Request) {
  const url = new URL(req.url);
  const token = process.env.TWILIO_AUTH_TOKEN, signature = req.headers.get("x-twilio-signature");
  if (!token || !signature) return new Response("Forbidden", { status: 403 });
  const form = Object.fromEntries(((await req.formData().catch(() => null)) ?? new FormData()).entries()) as Record<string, string>;
  const publicUrl = `${process.env.APP_URL}${url.pathname}${url.search}`;
  if (!twilio.validateRequest(token, signature, publicUrl, form)) return new Response("Forbidden", { status: 403 });
  const db = supabaseAdmin();

  if (url.searchParams.get("status")) {
    await db.from("messages").update({ status: form.MessageStatus }).eq("twilio_sid", form.MessageSid);
    return new Response(null, { status: 204 });
  }

  // STOP covers the number, so everyone who shares it is opted out. YES or START is the person's own
  // opt-in (or re-opt-in after a STOP), which carriers require us to honor; it also confirms a web
  // sign-up, and makes a Lead contact for someone who signed up but isn't on file yet (Zack, Dec 23).
  // It opts in only whoever asked, never everyone on the number. Rules: text_stop and text_start (0036).
  // One that can't be saved must show up as a failure in Twilio, never pass quietly.
  const from = form.From ?? "", yes = isStart(form.Body);
  if (isStop(form.Body)) {
    const { error } = await db.rpc("text_stop", { p_phone: from });
    if (error) throw new Error(`STOP wasn't saved (${error.code})`);
  }
  const { data: who, error } = await db.rpc(yes ? "text_start" : "contact_on_phone", { p_phone: from });
  if (error && yes) throw new Error(`YES wasn't saved (${error.code})`);
  const contactId = (who as string | null) ?? null;

  await db.from("messages").insert({
    contact_id: contactId, direction: "in", channel: form.MessageSid?.startsWith("MM") ? "mms" : "sms",
    body: form.Body ?? "", twilio_sid: form.MessageSid, status: "received", from_phone: form.From ?? null,
  });
  // Anyone who just said YES gets their sign-in link right away (Zack's pick, Dec 22 for deal
  // clients, Dec 23 for everyone else), after their YES is saved so Messages shows them in order. A failure here never
  // blocks the reply to Twilio; the console's Invite button still works as before.
  if (contactId && yes) {
    try { await autoInviteOnOptIn(db, contactId); } catch { /* Zack can still tap Invite */ }
  }

  // Twilio's Advanced Opt-Out sends the STOP/START confirmation text itself.
  return new Response("<Response/>", { headers: { "Content-Type": "text/xml" } });
}
