"use server";
import { supabaseServer } from "@/lib/supabase-server";
import { OPEN_STATUSES } from "@/lib/mls";
import { boxOf, goodCell, readTyped, type Cell, type NearHome } from "@/lib/snap";

// Reads our own listings table with the client's own sign-in, the same homes the search shows.
// A home whose seller keeps the address off the internet is left out on purpose: matching it by
// location would give the address away. Nothing about where someone is standing is saved.
const COLS = "listing_key,unparsed_address,city,postal_code,list_price,bedrooms_total,bathrooms_total_integer,living_area,lot_size_acres,home_type,standard_status,primary_photo_url,latitude,longitude,list_office_name,list_agent_full_name,source";
type Row = Record<string, string | number | null>;
const n = (v: unknown) => (v == null ? null : Number(v));
const home = (r: Row): NearHome => ({
  key: String(r.listing_key), address: String(r.unparsed_address ?? ""), city: r.city as string | null, zip: r.postal_code as string | null,
  price: n(r.list_price), beds: n(r.bedrooms_total), baths: n(r.bathrooms_total_integer), sqft: n(r.living_area), acres: n(r.lot_size_acres), land: r.home_type === "land",
  status: r.standard_status as string | null, photo: r.primary_photo_url as string | null, lat: n(r.latitude), lng: n(r.longitude),
  office: r.list_office_name as string | null, agent: r.list_agent_full_name as string | null, sample: r.source === "sample",
});

async function signedIn() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  return user ? sb : null;
}

export async function homesAround(cell: Cell): Promise<NearHome[] | null> {
  if (!goodCell(cell)) return null;
  const sb = await signedIn();
  if (!sb) return null;
  const b = boxOf(cell);
  const { data, error } = await sb.from("listings").select(COLS).in("standard_status", OPEN_STATUSES).eq("internet_address_display_yn", true)
    .not("unparsed_address", "is", null).gte("latitude", b.s).lt("latitude", b.n).gte("longitude", b.w).lt("longitude", b.e).limit(1000);
  return error ? null : ((data ?? []) as unknown as Row[]).map(home);
}

export async function homesByAddress(text: string): Promise<NearHome[] | null> {
  const t = readTyped(String(text ?? ""));
  if (!t.street) return [];
  const sb = await signedIn();
  if (!sb) return null;
  const like = t.street.replace(/[%_\\]/g, " ").split(/\s+/).filter(Boolean).join("%");
  const { data, error } = await sb.from("listings").select(COLS).in("standard_status", OPEN_STATUSES).eq("internet_address_display_yn", true)
    .ilike("unparsed_address", `${t.number ? `${t.number}%` : "%"}${like}%`).limit(30);
  if (error) return null;
  // "15" must not match "1500": check the whole number.
  return ((data ?? []) as unknown as Row[]).map(home).filter((h) => !t.number || new RegExp(`^${t.number}[A-Za-z]?\\b`).test(h.address)).slice(0, 8);
}

export type SnapFacts = { year: number | null; lot: number | null; days: number | null; listed: string | null; area: string | null; mls: string | null; type: string | null; open: { start_at: string; end_at: string | null } | null; picture: string | null };
export async function snapFacts(key: string): Promise<SnapFacts | null> {
  const sb = await signedIn();
  if (!sb) return null;
  const [{ data: l }, { data: o }, { data: pic }] = await Promise.all([
    sb.from("listings").select("year_built,lot_size_acres,days_on_market,on_market_date,subdivision_name,listing_id,property_sub_type").eq("listing_key", key).maybeSingle(),
    sb.from("open_houses").select("start_at,end_at").eq("listing_key", key).gte("end_at", new Date().toISOString()).order("start_at").limit(1),
    sb.from("home_pictures").select("id").eq("listing_key", key).limit(1),
  ]);
  if (!l) return null;
  return { year: l.year_built, lot: n(l.lot_size_acres), days: l.days_on_market, listed: l.on_market_date, area: l.subdivision_name, mls: l.listing_id, type: l.property_sub_type, open: o?.[0] ?? null, picture: (pic?.[0]?.id as string | undefined) ?? null };
}
