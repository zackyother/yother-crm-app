import twilio from "twilio";

export const BRAND_LINE = "Zack Yother | Capstone Realty | 256-783-5077";

export function twilioClient() {
  return twilio(process.env.TWILIO_ACCOUNT_SID!, process.env.TWILIO_AUTH_TOKEN!);
}

// A contact can be texted only after they opted in and never opted out.
export function canText(c: { phone: string | null; sms_opted_in_at: string | null; sms_opted_out_at: string | null }) {
  return !!c.phone && !!c.sms_opted_in_at && !c.sms_opted_out_at;
}

export function toE164(phone: string) {
  const d = phone.replace(/\D/g, "");
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  return null;
}

// The words Twilio itself acts on, on their own. A STOP with a period or a space after it isn't a
// keyword to Twilio, but it's plain what they want, so it counts here. YES has to be exact: Twilio
// wouldn't lift a block for "Yes!", and we'd wrongly think texts were on.
const STOP_WORDS = ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT", "REVOKE", "OPTOUT"];
const START_WORDS = ["START", "YES", "UNSTOP"];
export const isStop = (body: string | null | undefined) => STOP_WORDS.includes((body ?? "").trim().replace(/[\s.!,;:]+$/, "").toUpperCase());
export const isStart = (body: string | null | undefined) => START_WORDS.includes((body ?? "").trim().toUpperCase());
