import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-server";
import { feedReady, getMlsSettings, syncListings } from "@/lib/mls";

// Runs hourly on the live site (vercel.json), well inside the MLS rule of refreshing at least
// every 12 hours. Does nothing until the feed switch is on and its login is in Vercel.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ off: true });
  const db = supabaseAdmin();
  const s = await getMlsSettings(db);
  if (!feedReady(s)) return NextResponse.json({ off: true });
  return NextResponse.json(await syncListings(db));
}
