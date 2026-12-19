import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-server";
import { backupReady, runBackup } from "@/lib/backup";

export const maxDuration = 300;

// Nightly at 3:10 AM Central (09:10 UTC, vercel.json) on the live site: copies every table
// into a private backup file. Vercel sends CRON_SECRET as a bearer token, so nobody else can run it.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !backupReady()) return NextResponse.json({ off: true });
  const r = await runBackup(supabaseAdmin(), "nightly");
  return NextResponse.json(r.ok ? { ok: true, bytes: r.bytes, rows: r.rows } : { ok: false, error: r.error }, { status: r.ok ? 200 : 500 });
}
