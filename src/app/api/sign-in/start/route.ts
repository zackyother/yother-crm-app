import { NextResponse, after } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { toE164 } from "@/lib/texting";
import { resendReady, sendSignInEmail } from "@/lib/sign-in-email";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Starts a sign-in by texted or emailed code. Codes go only to people who already have a client
// page (no new accounts are made here). The answer is the same whether or not the number or email
// is on file, and takes about the same time, so this page can't be used to look people up.
export async function POST(req: Request) {
  const started = Date.now();
  const { phone, email, next } = await req.json().catch(() => ({}));
  const e164 = phone ? toE164(String(phone)) : null;
  const mail = email ? String(email).trim().toLowerCase() : "";
  if (!e164 && !EMAIL.test(mail)) {
    return NextResponse.json({ error: phone ? "Enter your 10-digit mobile number." : "Enter your email address." }, { status: 400 });
  }

  const sb = await supabaseServer();
  try {
    if (e164) {
      await sb.auth.signInWithOtp({ phone: e164, options: { shouldCreateUser: false } });
    } else {
      const dest = typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      const origin = new URL(req.url).origin;
      // With Resend set up, the site sends its own branded email; otherwise Supabase's mailer does.
      // It runs after the answer goes out, so the answer takes the same time either way.
      if (resendReady()) after(() => sendSignInEmail(origin, mail, dest).catch(() => undefined));
      else await sb.auth.signInWithOtp({
        email: mail,
        options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(dest)}` },
      });
    }
  } catch {
    // Same answer either way.
  }
  const wait = 900 - (Date.now() - started);
  if (wait > 0) await sleep(wait);
  return NextResponse.json({ ok: true });
}
