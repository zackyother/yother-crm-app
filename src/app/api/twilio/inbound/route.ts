import twilio from "twilio";
import { supabaseAdmin } from "@/lib/supabase-server";
import { START_WORDS, STOP_WORDS } from "@/lib/texting";
import { autoInviteOnOptIn } from "@/lib/auto-invite";

// Twilio calls this for incoming texts and delivery updates. Requests are checked against
// Twilio's signature so nobody else can post here.
export async function POST(req: Request) {
  const url = new URL(req.url);
  const form = Object.fromEntries((await req.formData()).entries()) as Record<string, string>;
  const signature = req.headers.get("x-twilio-signature") ?? "";
  const publicUrl = `${process.env.APP_URL}${url.pathname}${url.search}`;
  if (!twilio.validateRequest(process.env.TWILIO_AUTH_TOKEN!, signature, publicUrl, form)) {
    return new Response("Forbidden", { status: 403 });
  }
  const db = supabaseAdmin();

  if (url.searchParams.get("status")) {
    await db.from("messages").update({ status: form.MessageStatus }).eq("twilio_sid", form.MessageSid);
    return new Response(null, { status: 204 });
  }

  // Find the contact by phone. Ask the database only for numbers ending in the same last four
  // digits: a plain "all contacts" read stops at 1,000 rows, which missed newer contacts.
  const from = (form.From ?? "").replace(/^\+1/, "").replace(/\D/g, "");
  const { data: contacts } = from.length >= 10
    ? await db.from("contacts").select("id, phone").ilike("phone", `%${from.slice(-4)}%`).limit(50)
    : { data: [] as { id: string; phone: string | null }[] };
  let match = contacts?.find((c) => (c.phone ?? "").replace(/\D/g, "").endsWith(from));
  const word = (form.Body ?? "").trim().toUpperCase();

  // A YES from a number that signed up on the website but isn't on any contact yet: the sign-up
  // becomes a Lead contact first, so they get a page like everyone else (Zack, Dec 23). A bare
  // YES from a number that never signed up stays an unknown number.
  if (!match && START_WORDS.includes(word) && form.From) {
    const { data: newId } = await db.rpc("contact_from_text_signup", { p_phone: form.From });
    if (newId) match = { id: newId as string, phone: form.From };
  }

  if (match && STOP_WORDS.includes(word)) {
    await db.from("contacts").update({ sms_opted_out_at: new Date().toISOString() }).eq("id", match.id);
  } else if (START_WORDS.includes(word)) {
    // The person replied YES/START from their own phone: that is their own opt-in (or re-opt-in
    // after a STOP), which carriers require us to honor. It also confirms a pending web sign-up.
    const now = new Date().toISOString();
    if (match) await db.from("contacts").update({ sms_opted_in_at: now, sms_opted_out_at: null, sms_opt_in_source: "text reply" }).eq("id", match.id);
    if (form.From) await db.from("sms_signups").update({ confirmed_at: now }).eq("phone", form.From).is("confirmed_at", null);
  }

  await db.from("messages").insert({
    contact_id: match?.id ?? null, direction: "in", channel: form.MessageSid?.startsWith("MM") ? "mms" : "sms",
    body: form.Body ?? "", twilio_sid: form.MessageSid, status: "received", from_phone: form.From ?? null,
  });
  // Anyone who just said YES gets their sign-in link right away (Zack's pick, Dec 22 for deal
  // clients, Dec 23 for everyone else), after their YES is saved so Messages shows them in order. A failure here never
  // blocks the reply to Twilio; the console's Invite button still works as before.
  if (match && START_WORDS.includes(word)) {
    try { await autoInviteOnOptIn(db, match.id); } catch { /* Zack can still tap Invite */ }
  }

  // Twilio's Advanced Opt-Out sends the STOP/START confirmation text itself.
  return new Response("<Response/>", { headers: { "Content-Type": "text/xml" } });
}
