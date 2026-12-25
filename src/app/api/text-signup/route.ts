import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { CONSENT_TEXT } from "@/lib/consent";
import { mayStart } from "@/lib/code-gate";
import { toE164 } from "@/lib/texting";
import { isUsNumber } from "@/lib/us-phone";
import { sendConfirmRequest } from "@/lib/outbound";

// Public text sign-up. Saves the sign-up, then texts the number once asking them to reply YES.
// Nobody is opted in until that YES comes back (see the Twilio webhook). US numbers only, and at most
// 3 an hour per number, 5 an hour per sender and 20 an hour in all, shared with sign-up codes.
export async function POST(req: Request) {
  const { name, phone } = await req.json().catch(() => ({}));
  const to = toE164(String(phone ?? ""));
  const cleanName = String(name ?? "").trim().slice(0, 120);
  if (!cleanName || !to) return NextResponse.json({ error: "Please enter your name and a 10-digit US mobile number." }, { status: 400 });
  if (!isUsNumber(to)) return NextResponse.json({ error: "Please use a US mobile number." }, { status: 400 });
  if (!(await mayStart(req, "phone", to))) return NextResponse.json({ error: "Too many sign-ups for now. Please wait a little while, then try again." }, { status: 429 });

  const sb = await supabaseServer();
  const { error } = await sb.from("sms_signups").insert({ name: cleanName, phone: to, consent_text: CONSENT_TEXT });
  if (error) {
    const tooMany = error.message.includes("too many");
    return NextResponse.json({ error: tooMany ? "This number has already signed up today. Check your texts for our message." : "Something went wrong. Please try again." }, { status: tooMany ? 429 : 500 });
  }
  const sent = await sendConfirmRequest(to);
  return NextResponse.json({ ok: true, sent });
}
