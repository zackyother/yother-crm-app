import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-server";
import { runVaultCheck } from "@/lib/vault-mail";

export const maxDuration = 300;

// Every 15 minutes on the live site (vercel.json): files new Dotloop shares from the vault inbox.
// Does nothing until the vault inbox is connected.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ off: true });
  return NextResponse.json(await runVaultCheck(supabaseAdmin()));
}
