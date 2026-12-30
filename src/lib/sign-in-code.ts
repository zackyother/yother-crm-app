// Shared by the two screens where someone types a 6-digit code.

// Codes get pasted with a space in the middle ("123 456"), so spaces go before it's cut to six.
export const codeDigits = (typed: string) => typed.replace(/\D/g, "").slice(0, 6);

// What to tell someone whose code didn't work. Supabase gives a mistyped code and an old one the same
// answer ("otp_expired"), so the words have to cover both.
export function codeProblem(error: { status?: number; code?: string; name?: string }, sentBy: "text" | "email"): string {
  if (error.status === 429 || error.code?.startsWith("over_")) return "Too many tries for now. Wait a minute, then try again.";
  if (error.name === "AuthRetryableFetchError") return "We couldn't reach the server. Check your connection and try again.";
  return `That code didn't work. Check the newest ${sentBy} and type it again, or tap Send a new code.`;
}

// Supabase's own library does the checking, about 65 kB that nobody needs until a code is on its way.
// So the page opens without it and fetches it right after. Not later: once a new version of the site is
// up, a page opened before that can't fetch it any more.
export const readyForCode = () => import("@/lib/supabase-browser");

// Signs them in on this device. Nothing back means it worked.
export async function checkCode(to: { phone: string } | { email: string }, token: string) {
  try {
    const { supabaseBrowser } = await readyForCode();
    const { auth } = supabaseBrowser();
    return (await ("phone" in to ? auth.verifyOtp({ ...to, token, type: "sms" }) : auth.verifyOtp({ ...to, token, type: "email" }))).error;
  } catch {
    return { name: "AuthRetryableFetchError" }; // the library itself didn't load
  }
}
