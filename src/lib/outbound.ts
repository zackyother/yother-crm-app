import type { SupabaseClient } from "@supabase/supabase-js";
import { canText, toE164, twilioClient } from "@/lib/texting";
import { centralToday } from "@/lib/time";
import { isStaging } from "@/lib/staging";

type Contact = { id: string; phone: string | null; sms_opted_in_at: string | null; sms_opted_out_at: string | null };

// True once the live site has its Twilio settings. Until then nothing can go out.
export function textingReady() {
  return !isStaging() && !!process.env.TWILIO_ACCOUNT_SID && !!process.env.TWILIO_AUTH_TOKEN && !!process.env.TWILIO_MESSAGING_SERVICE_SID;
}

// Sends one text to one opted-in contact and logs it as a touch. On the test copy it only
// records the text as "test", so sample clients never get a real message.
// Returns the Twilio status, or an error message.
// `replyOk` is for replies: the caller already checked reply_block_reason() in the database,
// which also allows someone who texted Zack first (his pick, Dec 22). STOP always blocks.
export async function deliver(db: SupabaseClient, c: Contact, body: string, mediaUrl?: string | null, replyOk = false) {
  if (c.sms_opted_out_at) return { error: "They texted STOP, so texts to them are off" };
  if (!replyOk && !canText(c)) return { error: "This contact hasn't opted in to texts" };
  const to = toE164(c.phone ?? "");
  if (!to) return { error: "Phone number looks wrong" };

  let sid: string | null = null;
  let status = "test";
  if (!isStaging()) {
    if (!textingReady()) return { error: "Texting isn't connected yet" };
    // Sent through the Messaging Service, so once an approved RCS sender is added to that
    // service, Twilio tries RCS first and falls back to SMS by itself.
    const msg = await twilioClient().messages.create({
      messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID!,
      to,
      body,
      ...(mediaUrl ? { mediaUrl: [mediaUrl] } : {}),
      statusCallback: `${process.env.APP_URL}/api/twilio/inbound?status=1`,
    });
    sid = msg.sid;
    status = msg.status;
  }
  await db.from("touches").insert({ contact_id: c.id, happened_on: centralToday(), kind: "text", note: body.slice(0, 200) });
  await db.from("contacts").update({ last_touch: centralToday() }).eq("id", c.id);
  return { sid, status };
}

// The one text that may go to someone who isn't opted in yet: the "reply YES to confirm"
// message right after they sign up on the web form. Twilio itself still blocks it if that
// number ever texted STOP to this sender. Returns true only if Twilio accepted it.
export async function sendConfirmRequest(to: string) {
  if (isStaging() || !textingReady()) return false;
  try {
    await twilioClient().messages.create({
      messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID!,
      to,
      body: "Zack Yother, Capstone Realty: reply YES to confirm texts about your home purchase or sale. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.",
    });
    return true;
  } catch {
    return false;
  }
}
