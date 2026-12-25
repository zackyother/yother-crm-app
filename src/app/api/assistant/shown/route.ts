import { NextResponse } from "next/server";
import { rememberAssistant } from "@/lib/assistant/info";
import { supabaseServer } from "@/lib/supabase-server";

// A page's first-visit note was shown, so it doesn't come back for this person.
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const page = ((await req.json().catch(() => null)) as { page?: unknown } | null)?.page;
  if (page === "homes" || page === "deal") await rememberAssistant(sb, user, page);
  return NextResponse.json({ ok: true });
}
