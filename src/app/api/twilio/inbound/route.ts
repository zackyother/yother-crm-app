import twilio from "twilio";
import { supabaseAdmin } from "@/lib/supabase-server";
import { START_WORDS, STOP_WORDS } from "@/lib/texting";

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

  const from = (form.From ?? "").replace(/^\+1/, "");
  const { data: contacts } = await db.from("contacts").select("id, phone");
  const match = contacts?.find((c) => (c.phone ?? "").replace(/\D/g, "").endsWith(from.replace(/\D/g, "")));
  const word = (form.Body ?? "").trim().toUpperCase();

  if (match && STOP_WORDS.includes(word)) {
    await db.from("contacts").update({ sms_opted_out_at: new Date().toISOString() }).eq("id", match.id);
  } else if (match && START_WORDS.includes(word)) {
    await db.from("contacts").update({ sms_opted_in_at: new Date().toISOString(), sms_opted_out_at: null, sms_opt_in_source: "text reply" }).eq("id", match.id);
  }

  await db.from("messages").insert({
    contact_id: match?.id ?? null, direction: "in", channel: form.MessageSid?.startsWith("MM") ? "mms" : "sms",
    body: form.Body ?? "", twilio_sid: form.MessageSid, status: "received",
  });
  // Twilio's Advanced Opt-Out sends the STOP/START confirmation text itself.
  return new Response("<Response/>", { headers: { "Content-Type": "text/xml" } });
}
