import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

// MLS feed plumbing. Built for a RESO Web API feed (ValleyMLS through SourceRE), but nothing
// here is tied to one vendor: the address, resource names and brokerage credit are settings in
// the mls_settings table, and the secret lives only in Vercel env vars:
//   MLS_API_TOKEN                       a long-lived bearer token, or
//   MLS_TOKEN_URL + MLS_CLIENT_ID + MLS_CLIENT_SECRET   OAuth2 client credentials.
// The importer does nothing until the switch is on AND credentials exist.

export type MlsSettings = {
  feed_enabled: boolean;
  provider_name: string;
  api_base_url: string | null;
  property_resource: string;
  media_resource: string;
  open_house_resource: string;
  mls_name: string;
  agent_name: string;
  agent_phone: string;
  brokerage_name: string;
  brokerage_phone: string | null;
  idx_disclaimer: string;
  show_sold: boolean;
  refresh_hours: number;
  last_sync_at: string | null;
  last_sync_status: string | null;
  last_sync_count: number | null;
};

export const DEFAULT_SETTINGS: MlsSettings = {
  feed_enabled: false, provider_name: "ValleyMLS via SourceRE", api_base_url: null,
  property_resource: "Property", media_resource: "Media", open_house_resource: "OpenHouse",
  mls_name: "ValleyMLS", agent_name: "Zack Yother", agent_phone: "256-783-5077",
  brokerage_name: "Capstone Realty", brokerage_phone: null,
  idx_disclaimer: "Listing information is provided by ValleyMLS for consumers' personal, non-commercial use. Information is deemed reliable but is not guaranteed.",
  show_sold: false, refresh_hours: 12, last_sync_at: null, last_sync_status: null, last_sync_count: null,
};

// Asked once per page, however many parts of it need the settings.
export const getMlsSettings = cache(async (db: SupabaseClient): Promise<MlsSettings> => {
  const { data } = await db.from("mls_settings").select("*").eq("id", 1).maybeSingle();
  return { ...DEFAULT_SETTINGS, ...(data ?? {}) };
});

// How many homes are in the search. None means the feed isn't connected yet.
export const homesLoaded = cache(async (db: SupabaseClient): Promise<number> => (await db.from("listings").select("listing_key", { count: "exact", head: true })).count ?? 0);

export function hasCredentials() {
  return !!process.env.MLS_API_TOKEN || (!!process.env.MLS_TOKEN_URL && !!process.env.MLS_CLIENT_ID && !!process.env.MLS_CLIENT_SECRET);
}

export function feedReady(s: MlsSettings) {
  return s.feed_enabled && !!s.api_base_url && hasCredentials();
}

// Statuses a buyer can act on, in the order they show up.
export const OPEN_STATUSES = ["Active", "Coming Soon", "Active Under Contract", "Pending"];

// ---- RESO record -> listings row -------------------------------------------------------
// The feed's full record is never kept: it holds agents' private remarks and showing instructions.
// When the seller keeps the address off the internet, the database moves it to listing_private,
// which only Zack can read (migration 0036), so nothing here or on a page has to remember to.
type Reso = Record<string, unknown>;
const s = (v: unknown) => (v == null || v === "" ? null : String(v));
const n = (v: unknown) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
const i = (v: unknown) => { const x = n(v); return x == null ? null : Math.round(x); };
const b = (v: unknown, dflt = true) => (v == null ? dflt : v === true || v === "true" || v === "Y");
const d = (v: unknown) => (s(v) ? String(v).slice(0, 10) : null);

export function mapProperty(r: Reso) {
  const media = (Array.isArray(r.Media) ? (r.Media as Reso[]) : [])
    // Photos the MLS marks private or for agents or offices only never leave the feed.
    .filter((m) => s(m.MediaURL) && !/private|only/i.test(String(m.Permission ?? "")) && (!m.MediaCategory || String(m.MediaCategory).toLowerCase().includes("photo")))
    .sort((a, b2) => (n(a.Order) ?? 0) - (n(b2.Order) ?? 0));
  const address = s(r.UnparsedAddress) ??
    ([r.StreetNumber, r.StreetDirPrefix, r.StreetName, r.StreetSuffix, r.UnitNumber ? `#${r.UnitNumber}` : null].filter(Boolean).join(" ") || null);
  const row = {
    listing_key: String(r.ListingKey),
    listing_id: s(r.ListingId),
    source: "mls",
    standard_status: s(r.StandardStatus),
    property_type: s(r.PropertyType),
    property_sub_type: s(r.PropertySubType),
    list_price: n(r.ListPrice),
    original_list_price: n(r.OriginalListPrice),
    close_price: n(r.ClosePrice),
    unparsed_address: address,
    street_number: s(r.StreetNumber),
    street_name: s(r.StreetName),
    unit_number: s(r.UnitNumber),
    city: s(r.City),
    state_or_province: s(r.StateOrProvince),
    postal_code: s(r.PostalCode),
    county_or_parish: s(r.CountyOrParish),
    subdivision_name: s(r.SubdivisionName),
    latitude: n(r.Latitude),
    longitude: n(r.Longitude),
    bedrooms_total: i(r.BedroomsTotal),
    bathrooms_total_integer: i(r.BathroomsTotalInteger),
    bathrooms_full: i(r.BathroomsFull),
    bathrooms_half: i(r.BathroomsHalf),
    living_area: n(r.LivingArea),
    lot_size_acres: n(r.LotSizeAcres),
    year_built: i(r.YearBuilt),
    public_remarks: s(r.PublicRemarks),
    list_agent_full_name: s(r.ListAgentFullName),
    list_agent_mls_id: s(r.ListAgentMlsId),
    list_office_name: s(r.ListOfficeName),
    list_office_mls_id: s(r.ListOfficeMlsId),
    list_office_phone: s(r.ListOfficePhone),
    on_market_date: d(r.OnMarketDate),
    close_date: d(r.CloseDate),
    days_on_market: i(r.DaysOnMarket),
    internet_entire_listing_display_yn: b(r.InternetEntireListingDisplayYN),
    internet_address_display_yn: b(r.InternetAddressDisplayYN),
    internet_automated_valuation_display_yn: b(r.InternetAutomatedValuationDisplayYN),
    primary_photo_url: s(media[0]?.MediaURL),
    photos_count: i(r.PhotosCount) ?? media.length,
    modification_timestamp: s(r.ModificationTimestamp),
    imported_at: new Date().toISOString(),
  };
  const mediaRows = media.map((m, idx) => ({
    media_key: s(m.MediaKey) ?? `${row.listing_key}-${idx}`,
    listing_key: row.listing_key,
    sort: n(m.Order) ?? idx,
    media_url: String(m.MediaURL),
    short_description: s(m.ShortDescription),
    modification_timestamp: s(m.ModificationTimestamp),
  }));
  return { row, mediaRows };
}

// ---- Fetching ------------------------------------------------------------------------
async function bearer(): Promise<string> {
  if (process.env.MLS_API_TOKEN) return process.env.MLS_API_TOKEN;
  const res = await fetch(process.env.MLS_TOKEN_URL!, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: process.env.MLS_CLIENT_ID!, client_secret: process.env.MLS_CLIENT_SECRET! }),
  });
  if (!res.ok) throw new Error(`Token request failed (${res.status})`);
  return (await res.json()).access_token;
}

async function getJson(url: string, token: string) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, cache: "no-store" });
  if (!res.ok) throw new Error(`Feed answered ${res.status} for ${new URL(url).pathname}`);
  return res.json() as Promise<{ value: Reso[]; "@odata.nextLink"?: string }>;
}

// Pulls everything changed since the last run (or the last 30 days on the first run),
// a page at a time, and upserts it. Stops after maxPages so one run stays short;
// the next run picks up where this one left off.
export async function syncListings(db: SupabaseClient, opts: { maxPages?: number } = {}) {
  const settings = await getMlsSettings(db);
  if (!feedReady(settings)) return { ok: false, message: "Feed is off or has no credentials yet." };

  // Start from the newest change we already hold (less a small overlap), or 30 days back on the first run.
  const { data: latest } = await db.from("listings").select("modification_timestamp").eq("source", "mls")
    .not("modification_timestamp", "is", null).order("modification_timestamp", { ascending: false }).limit(1).maybeSingle();
  const since = latest?.modification_timestamp ? new Date(new Date(latest.modification_timestamp).getTime() - 5 * 60_000) : new Date(Date.now() - 30 * 86_400_000);
  const base = settings.api_base_url!.replace(/\/$/, "");
  const params = new URLSearchParams({
    $filter: `ModificationTimestamp gt ${since.toISOString()}`,
    $orderby: "ModificationTimestamp asc",
    $top: "200",
    $expand: settings.media_resource,
  });
  let url: string | undefined = `${base}/${settings.property_resource}?${params}`;
  let count = 0, pages = 0;
  try {
    const token = await bearer();
    while (url && pages < (opts.maxPages ?? 10)) {
      const page = await getJson(url, token);
      for (const rec of page.value ?? []) {
        if (!rec.ListingKey) continue;
        const { row, mediaRows } = mapProperty(rec);
        await db.from("listings").upsert(row);
        if (mediaRows.length) {
          await db.from("listing_media").delete().eq("listing_key", row.listing_key);
          await db.from("listing_media").insert(mediaRows);
        }
        count++;
      }
      url = page["@odata.nextLink"];
      pages++;
    }
    await syncOpenHouses(db, settings, base, token).catch(() => null);
    await db.from("mls_settings").update({
      last_sync_at: new Date().toISOString(),
      last_sync_status: url ? `Partial: ${count} listings, more on the next run` : `OK: ${count} listings updated`,
      last_sync_count: count, updated_at: new Date().toISOString(),
    }).eq("id", 1);
    return { ok: true, message: `${count} listings updated`, more: !!url };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Sync failed";
    await db.from("mls_settings").update({ last_sync_status: `Error: ${message}`, updated_at: new Date().toISOString() }).eq("id", 1);
    return { ok: false, message };
  }
}

async function syncOpenHouses(db: SupabaseClient, s2: MlsSettings, base: string, token: string) {
  const params = new URLSearchParams({ $filter: `OpenHouseStartTime ge ${new Date().toISOString()}`, $top: "200" });
  const page = await getJson(`${base}/${s2.open_house_resource}?${params}`, token);
  const rows = (page.value ?? []).filter((r) => r.OpenHouseKey && r.ListingKey).map((r) => ({
    open_house_key: String(r.OpenHouseKey), listing_key: String(r.ListingKey),
    start_at: s(r.OpenHouseStartTime), end_at: s(r.OpenHouseEndTime), remarks: s(r.OpenHouseRemarks),
  }));
  // Only keep open houses for listings we already have.
  const keys = [...new Set(rows.map((r) => r.listing_key))];
  if (!keys.length) return;
  const { data: have } = await db.from("listings").select("listing_key").in("listing_key", keys);
  const ok = new Set((have ?? []).map((h) => h.listing_key));
  const keep = rows.filter((r) => ok.has(r.listing_key));
  if (keep.length) await db.from("open_houses").upsert(keep);
}

// ---- Search (used by the Homes tab and the page assistant) ------------------------
// One shape for a search, kept in the page address (so a search can be shared or bookmarked),
// on the client's account (their last search, restored when they come back) and in saved searches.
export const HOME_TYPES: { key: string; label: string }[] = [
  { key: "house", label: "Houses" },
  { key: "townhouse", label: "Townhomes" },
  { key: "condo", label: "Condos" },
  { key: "manufactured", label: "Manufactured" },
  { key: "land", label: "Lots & land" },
];
export const SORTS: { key: string; label: string }[] = [
  { key: "", label: "Newest" },
  { key: "price_asc", label: "Price: low to high" },
  { key: "price_desc", label: "Price: high to low" },
  { key: "beds", label: "Most bedrooms" },
  { key: "sqft", label: "Largest" },
  { key: "lot", label: "Biggest lot" },
];

// Things people ask for that the feed has no plain filter for yet (a garage, a fenced yard, one
// level). Each one looks for those words in the listing's own description. It's a fixed list of
// home features on purpose: nothing here can describe who lives in a place or how an area is rated.
export const FEATURES: { key: string; label: string; words: string[] }[] = [
  { key: "garage", label: "Garage", words: ["garage"] },
  { key: "fence", label: "Fenced yard", words: ["fenced"] },
  { key: "porch", label: "Porch, patio or deck", words: ["porch", "patio", " deck"] },
  { key: "pool", label: "Pool", words: [" pool"] },
  { key: "onelevel", label: "One level", words: ["one level", "one-level", "single level", "single-level", "one story", "one-story", "single story", "single-story"] },
  { key: "mainbed", label: "Primary bedroom on main", words: ["primary suite on the main", "primary bedroom on the main", "primary on main", "primary on the main", "main level primary", "main-level primary", "master on main"] },
  { key: "office", label: "Home office", words: ["office", " study"] },
  { key: "bonus", label: "Bonus room", words: ["bonus room"] },
  { key: "basement", label: "Basement", words: ["basement"] },
  { key: "workshop", label: "Workshop", words: ["workshop", "workbench"] },
  { key: "fireplace", label: "Fireplace", words: ["fireplace"] },
  { key: "hardwood", label: "Hardwood floors", words: ["hardwood"] },
  { key: "stone", label: "Quartz or granite counters", words: ["quartz", "granite"] },
  { key: "gas", label: "Gas range", words: ["gas range", "gas cooktop", "gas stove"] },
  { key: "newbuild", label: "New construction", words: ["new construction", "newly built"] },
  { key: "culdesac", label: "Cul-de-sac", words: ["cul-de-sac", "cul de sac"] },
  { key: "wooded", label: "Wooded lot", words: ["wooded", "mature trees"] },
  { key: "water", label: "On the water", words: ["lakefront", "waterfront", "riverfront"] },
  { key: "stepfree", label: "Step-free or accessible features", words: ["step-free", "zero-step", "no-step", "wheelchair", "roll-in shower", "grab bars"] },
];

export type Bounds = { n: number; s: number; e: number; w: number };
export type Criteria = {
  area?: string; minPrice?: number; maxPrice?: number; beds?: number; baths?: number;
  status?: string; sort?: string; picks?: string;
  types?: string[]; minSqft?: number; minLot?: number; minYear?: number; days?: number;
  open?: boolean; cut?: boolean; bounds?: Bounds;
  features?: string[];                // keys from FEATURES; a home has to mention every one
  keys?: string[]; hide?: string[];   // set by the server only: a client's hearted homes, or homes they passed on
};

const num = (v?: string | null) => (v != null && v !== "" && !Number.isNaN(Number(v)) ? Number(v) : undefined);

export function criteriaFrom(sp: Record<string, string | undefined>): Criteria {
  const types = (sp.types ?? "").split(",").filter((t) => HOME_TYPES.some((h) => h.key === t));
  const features = [...new Set((sp.feat ?? "").split(","))].filter((k) => FEATURES.some((f) => f.key === k));
  const b = (sp.bounds ?? "").split(",").map(Number);
  const bounds = b.length === 4 && b.every((x) => Number.isFinite(x)) && b[0] > b[1] && b[2] > b[3] ? { n: b[0], s: b[1], e: b[2], w: b[3] } : undefined;
  return {
    area: sp.area?.trim().slice(0, 160) || undefined, minPrice: num(sp.min), maxPrice: num(sp.max),
    beds: num(sp.beds), baths: num(sp.baths), status: sp.status || undefined, sort: sp.sort || undefined, picks: sp.picks || undefined,
    types: types.length ? types : undefined, minSqft: num(sp.sqft), minLot: num(sp.lot), minYear: num(sp.year), days: num(sp.days),
    open: sp.open === "1" || undefined, cut: sp.cut === "1" || undefined, bounds,
    features: features.length ? features : undefined,
  };
}

// Saved values (jsonb) back into a clean Criteria, dropping anything unexpected.
export function criteriaFromSaved(v: unknown): Criteria {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const q = criteriaToQuery(o as Criteria);
  return criteriaFrom(Object.fromEntries(q.entries()));
}

export function criteriaToQuery(c: Criteria) {
  const q = new URLSearchParams();
  if (c.area) q.set("area", c.area);
  if (c.minPrice) q.set("min", String(c.minPrice));
  if (c.maxPrice) q.set("max", String(c.maxPrice));
  if (c.beds) q.set("beds", String(c.beds));
  if (c.baths) q.set("baths", String(c.baths));
  if (c.types?.length) q.set("types", c.types.join(","));
  if (c.minSqft) q.set("sqft", String(c.minSqft));
  if (c.minLot) q.set("lot", String(c.minLot));
  if (c.minYear) q.set("year", String(c.minYear));
  if (c.days) q.set("days", String(c.days));
  if (c.open) q.set("open", "1");
  if (c.cut) q.set("cut", "1");
  if (c.features?.length) q.set("feat", c.features.join(","));
  if (c.status) q.set("status", c.status);
  if (c.sort) q.set("sort", c.sort);
  if (c.bounds) q.set("bounds", [c.bounds.n, c.bounds.s, c.bounds.e, c.bounds.w].map((x) => x.toFixed(4)).join(","));
  return q;
}

const short = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(v % 1e6 ? 1 : 0)}M` : `$${Math.round(v / 1000)}K`);
export function describeCriteria(c: Criteria) {
  const typeNames = c.types?.length && c.types.length < HOME_TYPES.length ? c.types.map((t) => HOME_TYPES.find((h) => h.key === t)?.label).join(", ") : null;
  const parts = [
    c.area ?? (c.bounds ? "Map area" : null),
    c.minPrice && c.maxPrice ? `${short(c.minPrice)}–${short(c.maxPrice)}` : c.maxPrice ? `Under ${short(c.maxPrice)}` : c.minPrice ? `${short(c.minPrice)}+` : null,
    c.beds ? `${c.beds}+ bd` : null,
    c.baths ? `${c.baths}+ ba` : null,
    typeNames,
    c.minSqft ? `${c.minSqft.toLocaleString()}+ sq ft` : null,
    c.minLot ? `${c.minLot}+ acres` : null,
    c.minYear ? `Built ${c.minYear} or newer` : null,
    c.days ? `New in ${c.days} days` : null,
    c.open ? "Open houses" : null,
    c.cut ? "Price cuts" : null,
    ...(c.features ?? []).map((k) => FEATURES.find((f) => f.key === k)?.label),
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "All homes";
}

export const LISTING_CARD_COLUMNS =
  "listing_key,listing_id,source,standard_status,list_price,original_list_price,close_price,unparsed_address,city,postal_code,subdivision_name,latitude,longitude,bedrooms_total,bathrooms_total_integer,living_area,lot_size_acres,home_type,primary_photo_url,photos_count,list_office_name,list_agent_full_name,internet_address_display_yn,on_market_date,close_date,days_on_market";

export type ListingCard = {
  listing_key: string; listing_id: string | null; source: string; standard_status: string | null;
  list_price: number | null; original_list_price: number | null; close_price: number | null; unparsed_address: string | null; city: string | null;
  postal_code: string | null; subdivision_name: string | null; latitude: number | null; longitude: number | null;
  bedrooms_total: number | null; bathrooms_total_integer: number | null; living_area: number | null; lot_size_acres: number | null;
  home_type: string | null; primary_photo_url: string | null; photos_count: number | null; list_office_name: string | null; list_agent_full_name: string | null;
  internet_address_display_yn: boolean; on_market_date: string | null; close_date: string | null; days_on_market: number | null;
  open_house?: { start_at: string; end_at: string | null } | null;
};

export type Pin = { k: string; a: number; o: number; p: number | null; s: string | null };

// Homes with an open house coming up (for the "Open houses only" filter).
async function openKeys(db: SupabaseClient, c: Criteria) {
  if (!c.open) return undefined;
  const { data } = await db.from("open_houses").select("listing_key").gte("end_at", new Date().toISOString()).limit(2000);
  return [...new Set((data ?? []).map((o) => o.listing_key as string))];
}

// What someone typed, as places to look for: "Madison or Harvest" is both (a buyer's wish list can name
// several areas), and "Huntsville, AL" or "7 Oak St, Huntsville, AL 35801" is the part before the comma,
// since a listing keeps its street, town and state apart.
export function placesIn(area: string): string[] {
  return area.split(/\s+or\s+/i).map((x) => x.split(",").map((y) => y.trim()).filter(Boolean)[0] ?? "")
    .map((x) => x.replace(/[%()*\\.:"']/g, " ").trim().replace(/\s+(?:AL|Alabama)(?:\s+\d{5}(?:-\d{4})?)?$/i, "").trim()).filter(Boolean).slice(0, 12);
}

// Filters only. Shared by the page of results and the map pins, so both always agree.
// (Not async on purpose: awaiting a query builder runs it.)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function filtered(db: SupabaseClient, c: Criteria, columns: string, count?: "exact", open?: string[]): any {
  let q = db.from("listings").select(columns, count ? { count } : undefined);
  if (c.keys) q = q.in("listing_key", c.keys.length ? c.keys : ["__none__"]);
  else if (c.status === "Closed") q = q.eq("standard_status", "Closed");
  else if (c.status === "Pending") q = q.in("standard_status", ["Pending", "Active Under Contract"]);
  else if (c.status === "all") q = q.in("standard_status", OPEN_STATUSES);
  else if (c.status) q = q.eq("standard_status", c.status);
  else q = q.in("standard_status", ["Active", "Coming Soon"]);
  if (c.area) {
    const places = placesIn(c.area);
    const match = (a: string) => (/^\d{5}$/.test(a) ? `postal_code.eq.${a}` : `city.ilike.%${a}%,subdivision_name.ilike.%${a}%,unparsed_address.ilike.%${a}%,postal_code.eq.${a.slice(0, 5)}`);
    if (places.length) q = q.or(places.map(match).join(","));
  }
  if (c.minPrice) q = q.gte("list_price", c.minPrice);
  if (c.maxPrice) q = q.lte("list_price", c.maxPrice);
  if (c.beds) q = q.gte("bedrooms_total", c.beds);
  if (c.baths) q = q.gte("bathrooms_total_integer", c.baths);
  if (c.types?.length) q = q.in("home_type", c.types);
  if (c.minSqft) q = q.gte("living_area", c.minSqft);
  if (c.minLot) q = q.gte("lot_size_acres", c.minLot);
  if (c.minYear) q = q.gte("year_built", c.minYear);
  if (c.days) q = q.gte("on_market_date", new Date(Date.now() - c.days * 86_400_000).toISOString().slice(0, 10));
  if (c.cut) q = q.eq("price_cut", true);
  // Every feature must be mentioned (each .or() adds one more condition).
  for (const k of c.features ?? []) {
    const f = FEATURES.find((x) => x.key === k);
    if (f) q = q.or(f.words.map((w) => `public_remarks.ilike.%${w}%`).join(","));
  }
  if (c.bounds) q = q.lte("latitude", c.bounds.n).gte("latitude", c.bounds.s).lte("longitude", c.bounds.e).gte("longitude", c.bounds.w);
  if (c.hide?.length) q = q.not("listing_key", "in", `(${c.hide.map((k) => `"${k.replace(/"/g, "")}"`).join(",")})`);
  if (open) q = q.in("listing_key", open.concat("__none__"));
  return q;
}

// Every order ends on the listing's own key. Homes that tie (same price, same day) would otherwise come
// back in any order, and the next page could skip one or show it twice.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sorted(q: any, sort?: string) {
  const by = (col: string, up = false) => { q = q.order(col, { ascending: up, nullsFirst: false }); };
  if (sort === "price_asc") by("list_price", true);
  else if (sort === "price_desc") by("list_price");
  else if (sort === "beds") { by("bedrooms_total"); by("list_price", true); }
  else if (sort === "sqft") by("living_area");
  else if (sort === "lot") by("lot_size_acres");
  else by("on_market_date");
  return q.order("listing_key", { ascending: true });
}

export const PAGE_SIZE = 24;

// A home's next open house, asked for along with the home itself.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const withNextOpen = (q: any) => q.gte("open_houses.end_at", new Date().toISOString()).order("start_at", { referencedTable: "open_houses" }).limit(1, { referencedTable: "open_houses" });
const CARD_AND_OPEN = `${LISTING_CARD_COLUMNS},open_houses(start_at,end_at)`;
type Opens = { open_houses?: NonNullable<ListingCard["open_house"]>[] };
const cards = (rows: unknown) => ((rows ?? []) as (ListingCard & Opens)[]).map(({ open_houses, ...h }): ListingCard => ({ ...h, open_house: open_houses?.[0] ?? null }));

// Up to `size` results from the `from`th on, plus the total that match.
export async function searchPage(db: SupabaseClient, c: Criteria, from = 0, size = PAGE_SIZE) {
  const { data, count, error } = await withNextOpen(sorted(filtered(db, c, CARD_AND_OPEN, "exact", await openKeys(db, c)), c.sort)).range(from, from + size - 1);
  if (error && error.code !== "PGRST103") throw new Error(`Home search: ${error.message}`);   // PGRST103: past the last home
  const homes = cards(data);
  return { homes, total: (count as number | null) ?? from + homes.length };
}

// One home, or the ones like it, as cards.
export async function listingCards(db: SupabaseClient, pick: (q: any) => any): Promise<ListingCard[]> {   // eslint-disable-line @typescript-eslint/no-explicit-any
  return cards((await pick(withNextOpen(db.from("listings").select(CARD_AND_OPEN)))).data);
}

// Town and neighborhood names for the search box's suggestions. They hardly change, so a list is kept
// for an hour rather than read out of every listing each time someone opens Homes.
let places: { at: number; names: string[] } | null = null;
export async function homePlaces(db: SupabaseClient): Promise<string[]> {
  if (places && Date.now() - places.at < 3_600_000) return places.names;
  const seen = new Set<string>();
  for (let n = 0; n < 5; n++) {   // the database hands over 1,000 rows at most
    const { data, error } = await db.from("listings").select("city,subdivision_name").eq("internet_entire_listing_display_yn", true).in("standard_status", OPEN_STATUSES)
      .order("listing_key").range(n * 1000, n * 1000 + 999);
    if (error) break;
    for (const r of data) for (const x of [r.city, r.subdivision_name]) if (x) seen.add(x);
    if (data.length < 1000) break;
  }
  const names = [...seen].sort().slice(0, 300);
  if (names.length) places = { at: Date.now(), names };
  return names;
}

// Every match as a light pin for the map (price, spot, status), up to 2,000.
export async function searchPins(db: SupabaseClient, c: Criteria) {
  const { data } = await filtered(db, { ...c, bounds: undefined }, "listing_key,latitude,longitude,list_price,standard_status", undefined, await openKeys(db, c))
    .not("latitude", "is", null).limit(2000);
  return ((data ?? []) as unknown as { listing_key: string; latitude: number; longitude: number; list_price: number | null; standard_status: string | null }[])
    .map((r) => ({ k: r.listing_key, a: r.latitude, o: r.longitude, p: r.list_price, s: r.standard_status }));
}

export async function addOpenHouses(db: SupabaseClient, homes: ListingCard[]) {
  if (!homes.length) return;
  const { data } = await db.from("open_houses").select("listing_key,start_at,end_at").in("listing_key", homes.map((h) => h.listing_key))
    .gte("end_at", new Date().toISOString()).order("start_at");
  const next = new Map<string, { start_at: string; end_at: string | null }>();
  for (const o of data ?? []) if (!next.has(o.listing_key)) next.set(o.listing_key, { start_at: o.start_at, end_at: o.end_at });
  for (const h of homes) h.open_house = next.get(h.listing_key) ?? null;
}

// How many homes matching a saved search came on the market since the client last opened it.
export async function countNewSince(db: SupabaseClient, c: Criteria, since: string) {
  const { count } = await filtered(db, c, "listing_key", "exact", await openKeys(db, c)).gt("on_market_date", since.slice(0, 10)).limit(1);
  return count ?? 0;
}

// Just the number of matches (the assistant's "if you loosen this" suggestions).
export async function countHomes(db: SupabaseClient, c: Criteria) {
  const { count } = await filtered(db, c, "listing_key", "exact", await openKeys(db, c)).limit(1);
  return count ?? 0;
}

// The address a client may see. MLS rules let a seller hide the street address online.
export function shownAddress(l: { unparsed_address: string | null; city: string | null; internet_address_display_yn: boolean }) {
  if (!l.internet_address_display_yn) return l.city ? `Address withheld · ${l.city}` : "Address withheld";
  return [l.unparsed_address, l.city].filter(Boolean).join(", ");
}
