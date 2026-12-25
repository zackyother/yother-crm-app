import { NextResponse } from "next/server";
import { criteriaFrom, homePlaces, listingCards, searchPage, searchPins } from "@/lib/mls";
import { signedIn, signInCookie, supabaseServer } from "@/lib/supabase-server";

// Home search for the signed-in client: up to one page of results from the `from`th on, and (with
// pins=1) every match as a map pin. Reads through the client's own sign-in, so the database's display
// rules apply.
export async function GET(req: Request) {
  const no = () => NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!(await signInCookie())) return no();
  const sb = await supabaseServer();
  const sp = Object.fromEntries(new URL(req.url).searchParams.entries());
  const c = criteriaFrom(sp);
  // A client's sign-in reads only their own hearts and passes, so these don't have to wait to learn who
  // they are. Zack's reads everyone's, and his own search uses none of them.
  const [{ user, me }, { data: rows }, extra] = await Promise.all([
    signedIn(),
    sp.key || sp.places ? { data: [] } : sb.from("listing_reactions").select("listing_key,reaction,contact_id"),
    sp.key ? listingCards(sb, (q) => q.eq("listing_key", sp.key).limit(1)).then((homes) => ({ homes, total: homes.length })) : sp.places ? homePlaces(sb).then((places) => ({ places })) : null,
  ]);
  if (!user) return no();
  if (extra) return NextResponse.json(extra);
  const picks = (rows ?? []).filter((p) => !!me?.contact_id && p.contact_id === me.contact_id);
  // Hearted homes ("Saved homes") or passed ones come from the client's own picks; passed homes stay
  // out of every other search.
  if (c.picks === "like" || c.picks === "pass") c.keys = picks.filter((p) => p.reaction === c.picks).map((p) => p.listing_key);
  else c.hide = picks.filter((p) => p.reaction === "pass").map((p) => p.listing_key);
  const from = Math.max(0, Math.min(5000, Math.floor(Number(sp.from)) || 0));
  const found = await Promise.all([searchPage(sb, c, from), sp.pins === "1" ? searchPins(sb, c) : undefined]).catch(() => null);
  if (!found) return NextResponse.json({ error: "That search didn't load." }, { status: 503 });
  return NextResponse.json({ ...found[0], pins: found[1] }, { headers: { "Cache-Control": "private, no-store" } });
}
