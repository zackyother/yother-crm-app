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

export const STOP_WORDS = ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"];
export const START_WORDS = ["START", "YES", "UNSTOP"];
