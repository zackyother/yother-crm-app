import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { addOpenHouses, criteriaFrom, LISTING_CARD_COLUMNS, searchPage, searchPins, type ListingCard } from "@/lib/mls";

// Home search for the signed-in client: one page of results, and (with pins=1) every match as a
// map pin. Reads through the client's own sign-in, so the database's display rules apply.
export async function GET(req: Request) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const url = new URL(req.url);
  const sp = Object.fromEntries(url.searchParams.entries());
  const c = criteriaFrom(sp);
  // Hearted homes ("Saved homes") or passed ones come from the client's own picks; passed homes
  // stay out of every other search.
  const { data: profile } = await sb.from("profiles").select("contact_id").eq("id", user.id).maybeSingle();
  const { data: picks } = profile?.contact_id
    ? await sb.from("listing_reactions").select("listing_key, reaction").eq("contact_id", profile.contact_id)
    : { data: [] as { listing_key: string; reaction: string }[] };
  if (c.picks === "like" || c.picks === "pass") c.keys = (picks ?? []).filter((p) => p.reaction === c.picks).map((p) => p.listing_key);
  else c.hide = (picks ?? []).filter((p) => p.reaction === "pass").map((p) => p.listing_key);
  if (sp.key) {
    const { data } = await sb.from("listings").select(LISTING_CARD_COLUMNS).eq("listing_key", sp.key).limit(1);
    const homes = (data ?? []) as unknown as ListingCard[];
    await addOpenHouses(sb, homes);
    return NextResponse.json({ homes, total: homes.length });
  }
  const page = Math.max(0, Math.min(100, Number(sp.page) || 0));
  const [results, pins] = await Promise.all([
    searchPage(sb, c, page),
    sp.pins === "1" ? searchPins(sb, c) : Promise.resolve(undefined),
  ]);
  return NextResponse.json({ ...results, pins }, { headers: { "Cache-Control": "private, no-store" } });
}
