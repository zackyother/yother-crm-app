// Owner-only test copy ("staging"). It runs only on the staging branch's preview, which
// Vercel keeps behind Zack's Vercel login, and it reads a separate database of sample data.
const PRODUCTION_DB = "rjppyyfdebkpqafaxukn";

export function isStaging(): boolean {
  return (
    process.env.NEXT_PUBLIC_STAGING === "1" &&
    process.env.VERCEL_ENV !== "production" &&
    !(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").includes(PRODUCTION_DB)
  );
}

// Open self sign-up ("Create a free account"). On for the test site. On the live site it stays
// off until Zack says so (he chose to wait for the ValleyMLS feed and emailed codes):
// set SIGNUP_OPEN=1 in Vercel's production settings and redeploy to turn it on.
export function signupOpen(): boolean {
  return isStaging() || process.env.SIGNUP_OPEN === "1";
}

// "Save Zack's contact" card and buttons (Dec 22). Test site only until Zack has looked at it
// (his words: "let me think on that. I'd need to look at it"). To turn on live, set
// NEXT_PUBLIC_CONTACT_CARD=1 in Vercel's production settings and redeploy.
export function contactCardOn(): boolean {
  return process.env.NEXT_PUBLIC_STAGING === "1" || process.env.NEXT_PUBLIC_CONTACT_CARD === "1";
}
