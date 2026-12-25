import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { cleanJpeg } from "@/lib/snap";

const BUCKET = "home-pictures";
const MAX = 3 * 1024 * 1024;

// Keeps one picture of a home a client took in front of it, only after they tap "Keep my picture".
// It goes in with the client's own sign-in, so the database's rules decide where it can land. The
// home is saved too, and a newer picture of the same home takes the place of the older one.
export async function POST(req: Request) {
  const key = new URL(req.url).searchParams.get("key") ?? "";
  const no = (m: string, status: number) => NextResponse.json({ error: m }, { status });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return no("Sign in first.", 401);
  const { data: p } = await sb.from("profiles").select("contact_id, role").eq("id", user.id).maybeSingle();
  if (!p?.contact_id || p.role === "agent") return no("Only clients keep pictures.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return no("That picture is too big.", 413);
  const { data: l } = await sb.from("listings").select("listing_key").eq("listing_key", key).maybeSingle();
  if (!l) return no("That home isn't listed.", 404);
  const raw = new Uint8Array(await req.arrayBuffer());
  const clean = raw.length <= MAX ? cleanJpeg(raw) : null;
  if (!clean) return no("That isn't a picture we can keep.", 400);

  const { data: old } = await sb.from("home_pictures").select("id, storage_path").eq("contact_id", p.contact_id).eq("listing_key", key).maybeSingle();
  const path = `${p.contact_id}/${crypto.randomUUID()}.jpg`;
  const up = await sb.storage.from(BUCKET).upload(path, clean, { contentType: "image/jpeg", upsert: false });
  if (up.error) return no("That didn't save.", 500);
  // The row and the old file: whichever step fails, no file is left that the client can't see and delete.
  if (old) await sb.from("home_pictures").delete().eq("id", old.id);
  const { data: row, error } = await sb.from("home_pictures").insert({ contact_id: p.contact_id, listing_key: key, storage_path: path }).select("id").single();
  if (error || !row) {
    await sb.storage.from(BUCKET).remove([path, ...(old ? [old.storage_path] : [])]);
    return no("That didn't save.", 500);
  }
  if (old) await sb.storage.from(BUCKET).remove([old.storage_path]);
  await sb.from("listing_reactions").upsert({ contact_id: p.contact_id, listing_key: key, reaction: "like" });
  return NextResponse.json({ id: row.id });
}
