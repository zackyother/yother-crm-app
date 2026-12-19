import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";

// Sign out and go back to the sign-in page.
export async function POST(req: Request) {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
}
