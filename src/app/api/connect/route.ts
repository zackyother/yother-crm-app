import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { CONSENT_TEXT } from "@/lib/consent";
import { gateDb, mayStart, senderIp } from "@/lib/code-gate";
import { toE164 } from "@/lib/texting";
import { isUsNumber } from "@/lib/us-phone";
import { sendConfirmRequest } from "@/lib/outbound";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const INTERESTS = ["buying", "selling", "other"];

// "Let's connect": someone without a client page leaves their details. The database files them as
// a new lead (or a note on the contact who already has that phone or email) and puts them on
// Zack's list for today. The answer is always the same, so nobody learns who is in the CRM.
// Spam guards: a hidden field people never see, a minimum time on the form, and per-sender,
// per-number and hourly caps in the database.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim().slice(0, 120);
  const phone = body.phone ? toE164(String(body.phone)) : null;
  const email = String(body.email ?? "").trim().toLowerCase();
  const interest = INTERESTS.includes(body.interest) ? body.interest : "";
  const note = String(body.note ?? "").trim().slice(0, 1000);
  const wantsTexts = body.wantsTexts === true;

  if (!name) return NextResponse.json({ error: "Please add your name." }, { status: 400 });
  if (body.phone && !phone) return NextResponse.json({ error: "Please check the mobile number (10 digits)." }, { status: 400 });
  if (email && !EMAIL.test(email)) return NextResponse.json({ error: "Please check the email address." }, { status: 400 });
  if (!phone && !email) return NextResponse.json({ error: "Please add a mobile number or an email so Zack can reach you." }, { status: 400 });
  if (!interest) return NextResponse.json({ error: "Please pick what brings you here." }, { status: 400 });
  if (wantsTexts && !phone) return NextResponse.json({ error: "Add a mobile number to get texts, or untick the box." }, { status: 400 });
  if (wantsTexts && !isUsNumber(phone)) return NextResponse.json({ error: "Texts go to US mobile numbers only. Change the number, or untick the box." }, { status: 400 });

  // Bots fill the hidden field or post the form within a second or two. Say thanks and keep nothing.
  const openedAt = Number(body.openedAt);
  if (body.website || !Number.isFinite(openedAt) || Date.now() - openedAt < 2500) return NextResponse.json({ ok: true });

  const ip = senderIp(req);
  const day = new Date().toISOString().slice(0, 10);
  const source = ip ? createHash("sha256").update(`${ip}|${day}|yother-connect`).digest("hex").slice(0, 32) : null;

  const sb = await gateDb();
  const { error } = await sb.rpc("submit_connect_request", {
    p_name: name, p_phone: phone, p_email: email || null, p_interest: interest, p_note: note || null,
    p_wants_texts: wantsTexts, p_source: source,
  });
  if (error) return NextResponse.json({ error: "Something went wrong. Please try again, or text Zack at 256-783-5077." }, { status: 500 });

  // Texts only through the usual sign-up: one "reply YES" text, at most 3 sign-ups a day per number,
  // within the same caps as every other text a stranger can start.
  // Nobody is opted in until they reply YES.
  if (wantsTexts && phone && (await mayStart(req, "phone", phone))) {
    const { error: signupError } = await sb.from("sms_signups").insert({ name, phone, consent_text: CONSENT_TEXT });
    if (!signupError) await sendConfirmRequest(phone);
  }
  return NextResponse.json({ ok: true });
}
