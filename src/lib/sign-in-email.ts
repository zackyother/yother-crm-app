import { createHash } from "node:crypto";
import { supabaseAdmin } from "./supabase-server";
import { isStaging } from "./staging";

// Sign-in emails through Resend (resend.com), with Zack's own look and wording.
//
// Switched on by three Vercel settings (Production only):
//   RESEND_API_KEY   the key from Resend (Settings > API keys)
//   EMAIL_FROM       who it's from, e.g.  Zack Yother <zack@yourdomain.com>  (a verified domain)
//   SUPABASE_SERVICE_ROLE_KEY  (already set)
// Optional: EMAIL_REPLY_TO  where replies go (defaults to none, so replies go to EMAIL_FROM).
//
// Until they're set, sign-in emails go the old way (Supabase's own mailer), so nothing breaks.
// Codes still come from Supabase: the site asks Supabase for a one-time code and link for an
// existing client, and only the delivery changes.

const MAX_PER_HOUR = 5;

export function resendReady(): boolean {
  return !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM && process.env.SUPABASE_SERVICE_ROLE_KEY) && !isStaging();
}

// Sends the email when the address belongs to an existing sign-in. Never says whether it does.
export async function sendSignInEmail(origin: string, email: string, next: string): Promise<void> {
  const admin = supabaseAdmin();
  const { data: users, error: findError } = await admin.rpc("find_auth_user", { p_phone: null, p_email: email });
  if (findError) { console.error("A sign-in email didn't go out", { step: "find", code: findError.code }); return; }
  if (!(users as unknown[] | null)?.length) return;

  const hash = createHash("sha256").update(email).digest("hex");
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from("sign_in_emails").select("id", { count: "exact", head: true }).eq("email_hash", hash).gte("sent_at", since);
  if ((count ?? 0) >= MAX_PER_HOUR) return;

  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const code = data?.properties?.email_otp;
  const tokenHash = data?.properties?.hashed_token;
  if (error || !code || !tokenHash) { console.error("A sign-in email didn't go out", { step: "code", code: error?.code }); return; }
  const link = `${origin}/auth/confirm?token_hash=${encodeURIComponent(tokenHash)}&type=email&next=${encodeURIComponent(next)}`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [email],
      ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
      subject: `${code} is your sign-in code`,
      html: signInHtml(code, link),
      text: signInText(code, link),
    }),
  }).catch(() => null);
  if (!res?.ok) console.error("A sign-in email didn't go out", { step: "resend", status: res?.status });
  else await admin.from("sign_in_emails").insert({ email_hash: hash });
}

export function signInText(code: string, link: string): string {
  return [
    `Your code for Zack Yother's client page is ${code}.`,
    "",
    "Type it on the sign-in screen, or open this link on the device you're using:",
    link,
    "",
    "The code works once and expires in an hour. If you didn't ask for it, you can ignore this email.",
    "",
    "Zack Yother · Capstone Realty · Huntsville, AL",
  ].join("\n");
}

// Plain tables and inline styles, so it looks right in Gmail, Outlook and Apple Mail.
export function signInHtml(code: string, link: string): string {
  const spaced = `${code.slice(0, 3)}&nbsp;${code.slice(3)}`;
  return `<!doctype html><html><body style="margin:0;padding:0;background:#F6F7F9;">
<div style="display:none;max-height:0;overflow:hidden;">Your code is ${code}. It works once and expires in an hour.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F7F9;padding:28px 12px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#14202B;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border:1px solid #E3E7EC;border-radius:16px;">
<tr><td style="padding:22px 24px 0;">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="width:40px;height:40px;border-radius:20px;background:#16324F;color:#ffffff;font-weight:700;font-size:15px;text-align:center;vertical-align:middle;">ZY</td>
    <td style="padding-left:12px;"><div style="font-weight:700;font-size:15px;">Zack Yother</div><div style="color:#5B6672;font-size:13px;">Capstone Realty</div></td>
  </tr></table>
</td></tr>
<tr><td style="padding:22px 24px 4px;">
  <div style="font-size:20px;font-weight:700;line-height:1.3;">Here&rsquo;s your sign-in code</div>
  <div style="color:#5B6672;font-size:15px;line-height:1.5;margin-top:6px;">Type it on the sign-in screen to open your client page.</div>
</td></tr>
<tr><td style="padding:14px 24px;">
  <div style="background:#E8EEF5;border-radius:12px;padding:16px;text-align:center;font-size:32px;letter-spacing:4px;font-weight:700;color:#16324F;font-family:'SF Mono',Menlo,Consolas,monospace;">${spaced}</div>
</td></tr>
<tr><td style="padding:4px 24px 6px;" align="center">
  <a href="${link}" style="display:inline-block;background:#16324F;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px;">Or open my page</a>
</td></tr>
<tr><td style="padding:14px 24px 22px;color:#5B6672;font-size:13px;line-height:1.5;">
  The code works once and expires in an hour. The button signs you in on the device you open it on. If you didn&rsquo;t ask for this, you can ignore this email.
</td></tr>
</table>
<div style="color:#8A939D;font-size:12px;margin-top:14px;line-height:1.5;">Zack Yother &middot; Brokered by Capstone Realty &middot; Huntsville, AL</div>
</td></tr></table></body></html>`;
}
