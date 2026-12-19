import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { CONSENT_TEXT } from "@/lib/consent";
import { toE164, twilioClient } from "@/lib/texting";

// The one text that may go to someone who isn't opted in yet: the "reply YES to confirm"
// message right after they sign up on the web form. Twilio itself still blocks it if that
// number ever texted STOP to this sender. Returns true only if Twilio accepted it.
async function sendConfirmRequest(to: string) {
  const ready = !!process.env.TWILIO_ACCOUNT_SID && !!process.env.TWILIO_AUTH_TOKEN && !!process.env.TWILIO_MESSAGING_SERVICE_SID;
  if (!ready) return false;
  try {
    await twilioClient().messages.create({
      messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID!,
      to,
      body: "Zack Yother, Capstone Realty: reply YES to confirm texts about your home purchase or sale. Msg & data rates may apply. Reply STOP to opt out.",
    });
    return true;
  } catch {
    return false;
  }
}

// Public text sign-up. Saves the sign-up, then texts the number once asking them to reply YES.
// Nobody is opted in until that YES comes back (see the Twilio webhook).
export async function POST(req: Request) {
  const { name, phone } = await req.json().catch(() => ({}));
  const to = toE164(String(phone ?? ""));
  const cleanName = String(name ?? "").trim().slice(0, 120);
  if (!cleanName || !to) return NextResponse.json({ error: "Please enter your name and a 10-digit US mobile number." }, { status: 400 });

  const sb = await supabaseServer();
  const { error } = await sb.from("sms_signups").insert({ name: cleanName, phone: to, consent_text: CONSENT_TEXT });
  if (error) {
    const tooMany = error.message.includes("too many");
    return NextResponse.json({ error: tooMany ? "This number has already signed up today. Check your texts for our message." : "Something went wrong. Please try again." }, { status: tooMany ? 429 : 500 });
  }
  const sent = await sendConfirmRequest(to);
  return NextResponse.json({ ok: true, sent });
}
