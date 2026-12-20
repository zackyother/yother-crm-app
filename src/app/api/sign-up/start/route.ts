import { createHash } from "node:crypto";
import { NextResponse, after } from "next/server";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase-server";
import { toE164 } from "@/lib/texting";
import { isUsNumber } from "@/lib/us-phone";
import { signupOpen } from "@/lib/staging";
import { resendReady, sendSignInEmail } from "@/lib/sign-in-email";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const INTERESTS = ["buying", "selling", "other"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hash = (s: string) => createHash("sha256").update(`${s}|yother-signup`).digest("hex").slice(0, 40);

// Starts a new account for anyone who finds the client page: emails (or texts) a 6-digit code.
// The account itself is made only after the code is typed, by claim_self_signup (see /welcome),
// which files the person as a Lead on Zack's Today list and opens home search for them.
//
// Guards against bots and texting fraud:
// - a hidden field people never see, and a minimum time on the form;
// - US mobile numbers only (Canada and the Caribbean share +1 and are the usual fraud targets);
// - caps per number or email, per sender and in total (signup_gate in the database), tighter for texts;
// - the answer is the same whether or not the person already has an account.
export async function POST(req: Request) {
  if (!signupOpen()) return NextResponse.json({ error: "Sign-up isn't open yet." }, { status: 404 });
  const started = Date.now();
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim().slice(0, 120);
  const interest = INTERESTS.includes(body.interest) ? body.interest : "";
  const e164 = body.phone ? toE164(String(body.phone)) : null;
  const email = String(body.email ?? "").trim().toLowerCase().slice(0, 254);

  if (!name) return NextResponse.json({ error: "Please add your name." }, { status: 400 });
  if (!interest) return NextResponse.json({ error: "Please pick what brings you here." }, { status: 400 });
  if (body.phone) {
    if (!e164) return NextResponse.json({ error: "Enter your 10-digit mobile number." }, { status: 400 });
    if (!isUsNumber(e164)) return NextResponse.json({ error: "Please use a US mobile number, or sign up with your email instead." }, { status: 400 });
  } else if (!EMAIL.test(email)) {
    return NextResponse.json({ error: "Enter your email address." }, { status: 400 });
  }

  const finish = async () => {
    const wait = 900 - (Date.now() - started);
    if (wait > 0) await sleep(wait);
    return NextResponse.json({ ok: true });
  };

  // Bots fill the hidden field or post within a couple of seconds. Answer as usual and send nothing.
  const openedAt = Number(body.openedAt);
  if (body.website || !Number.isFinite(openedAt) || Date.now() - openedAt < 2500) return finish();

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
  const sb = await supabaseServer();
  const { data: allowed } = await sb.rpc("signup_gate", {
    p_channel: e164 ? "phone" : "email",
    p_who_hash: hash(e164 ?? email),
    p_source_hash: ip ? hash(`ip:${ip}`) : null,
  });
  if (allowed !== true) {
    await sleep(Math.max(0, 900 - (Date.now() - started)));
    return NextResponse.json({ error: "Too many codes for now. Please wait a little while, then try again." }, { status: 429 });
  }

  const origin = new URL(req.url).origin;
  const meta = { name, interest };
  try {
    if (e164) {
      await sb.auth.signInWithOtp({ phone: e164, options: { shouldCreateUser: true, data: meta } });
    } else if (resendReady()) {
      // Branded email through Resend: make the (unconfirmed) login first, then send the usual code email.
      after(async () => {
        const admin = supabaseAdmin();
        const { data: found } = await admin.rpc("find_auth_user", { p_phone: null, p_email: email });
        if (!(found as unknown[] | null)?.length) await admin.auth.admin.createUser({ email, email_confirm: false, user_metadata: meta });
        await sendSignInEmail(origin, email, "/welcome");
      });
    } else {
      await sb.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true, data: meta, emailRedirectTo: `${origin}/auth/confirm?next=/welcome` },
      });
    }
  } catch {
    // Same answer either way.
  }
  return finish();
}
