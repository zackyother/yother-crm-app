import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { CONSENT_TEXT } from "@/lib/consent";
import { mayStart } from "@/lib/code-gate";
import { isUsNumber } from "@/lib/us-phone";
import { sendConfirmRequest } from "@/lib/outbound";

// Sign-up from a client's personal link: the database records it for the link's contact (same
// consent text and limits as the public form) and hands back the number to text "reply YES" to.
export async function POST(req: Request) {
  const { token } = await req.json().catch(() => ({}));
  if (typeof token !== "string" || token.length < 24) return NextResponse.json({ error: "This link isn't valid. Ask Zack for a new one." }, { status: 400 });
  const sb = await supabaseServer();
  const { data: phone, error } = await sb.rpc("text_signup_with_link", { p_token: token, p_consent: CONSENT_TEXT });
  if (error || typeof phone !== "string") {
    const tooMany = error?.message.includes("too many");
    return NextResponse.json({ error: tooMany ? "You've already signed up today. Check your texts for our message." : "This link isn't valid. Ask Zack for a new one." }, { status: tooMany ? 429 : 400 });
  }
  // The number is the one Zack has on file. The sign-up is saved either way; the text keeps to the same caps.
  if (!isUsNumber(phone)) return NextResponse.json({ ok: true, sent: false });
  if (!(await mayStart(req, "phone", phone))) return NextResponse.json({ error: "Too many sign-ups for now. Please wait a little while, then try again." }, { status: 429 });
  const sent = await sendConfirmRequest(phone);
  return NextResponse.json({ ok: true, sent });
}
