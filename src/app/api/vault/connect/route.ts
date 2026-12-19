import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { requireAgent, supabaseAdmin } from "@/lib/supabase-server";
import { GMAIL_SCOPE, getVaultSettings, googleReady, sha256 } from "@/lib/vault-mail";

// Starts the one-time Google sign-in for the vault inbox. Allowed for Zack when signed in to the
// site, or with the one-time setup link (a code that expires), since site sign-in waits on Twilio.
export async function GET(req: Request) {
  if (!googleReady() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return new NextResponse("The Google app details aren't in Vercel yet (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET).", { status: 503 });
  }
  const url = new URL(req.url);
  const code = url.searchParams.get("t");
  let allowed = false;
  if (code) {
    const s = await getVaultSettings(supabaseAdmin());
    allowed = !!s?.setup_token_hash && s.setup_token_hash === sha256(code)
      && !!s.setup_token_expires_at && new Date(s.setup_token_expires_at) > new Date();
  } else {
    allowed = (await requireAgent()).agent;
  }
  if (!allowed) return new NextResponse("This setup link has expired or isn't valid. Ask Claude for a new one.", { status: 403 });

  const state = randomBytes(24).toString("hex");
  const google = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  google.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${url.origin}/api/vault/callback`,
    response_type: "code",
    scope: GMAIL_SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();
  const res = NextResponse.redirect(google);
  res.cookies.set("vault_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/vault", maxAge: 600 });
  return res;
}
