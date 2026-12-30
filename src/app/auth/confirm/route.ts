import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { safeNext } from "@/lib/safe-next";
import { supabaseServer } from "@/lib/supabase-server";

// Where the link in a sign-in email lands. Signs the person in on this device, then opens their page.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const dest = safeNext(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = (url.searchParams.get("type") ?? "email") as EmailOtpType;

  const sb = await supabaseServer();
  let ok = false;
  if (code) ok = !(await sb.auth.exchangeCodeForSession(code)).error;
  else if (tokenHash) ok = !(await sb.auth.verifyOtp({ token_hash: tokenHash, type })).error;

  return NextResponse.redirect(new URL(ok ? dest : `/login?link=expired&next=${encodeURIComponent(dest)}`, url.origin), { status: 303 });
}
