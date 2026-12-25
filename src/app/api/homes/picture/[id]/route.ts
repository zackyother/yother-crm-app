import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";

const BUCKET = "home-pictures";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function find(id: string) {
  const sb = await supabaseServer();
  if (!UUID.test(id)) return { sb, row: null };
  // The database's rules decide who gets a row: the client who took it, or the agent.
  const { data } = await sb.from("home_pictures").select("id, storage_path").eq("id", id).maybeSingle();
  return { sb, row: data };
}

// Shows one kept picture through a link that stops working after a minute. Nothing here is public.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { sb, row } = await find((await params).id);
  const { data } = row ? await sb.storage.from(BUCKET).createSignedUrl(row.storage_path, 60) : { data: null };
  if (!data) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}

// Deletes the file first, then its row, so a picture is never gone from the screen but still stored.
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { sb, row } = await find((await params).id);
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { data: gone, error } = await sb.storage.from(BUCKET).remove([row.storage_path]);
  if (error || !gone?.length) return NextResponse.json({ error: "That didn't delete." }, { status: 500 });
  await sb.from("home_pictures").delete().eq("id", row.id);
  return NextResponse.json({ ok: true });
}
