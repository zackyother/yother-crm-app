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
