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

export async function getMlsSettings(db: SupabaseClient): Promise<MlsSettings> {
  const { data } = await db.from("mls_settings").select("*").eq("id", 1).maybeSingle();
  return { ...DEFAULT_SETTINGS, ...(data ?? {}) };
}

export function hasCredentials() {
  return !!process.env.MLS_API_TOKEN || (!!process.env.MLS_TOKEN_URL && !!process.env.MLS_CLIENT_ID && !!process.env.MLS_CLIENT_SECRET);
}

export function feedReady(s: MlsSettings) {
  return s.feed_enabled && !!s.api_base_url && hasCredentials();
}

// Statuses a buyer can act on, in the order they show up.
export const OPEN_STATUSES = ["Active", "Coming Soon", "Active Under Contract", "Pending"];

// ---- RESO record -> listings row -------------------------------------------------------
type Reso = Record<string, unknown>;
const s = (v: unknown) => (v == null || v === "" ? null : String(v));
const n = (v: unknown) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
const i = (v: unknown) => { const x = n(v); return x == null ? null : Math.round(x); };
const b = (v: unknown, dflt = true) => (v == null ? dflt : v === true || v === "true" || v === "Y");
const d = (v: unknown) => (s(v) ? String(v).slice(0, 10) : null);

export function mapProperty(r: Reso) {
  const media = (Array.isArray(r.Media) ? (r.Media as Reso[]) : [])
    .filter((m) => s(m.MediaURL) && (!m.MediaCategory || String(m.MediaCategory).toLowerCase().includes("photo")))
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
    raw: { ...r, Media: undefined },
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

// ---- Search (used by the Homes tab and, later, the AI assistant) ------------------------
export type Criteria = {
  area?: string; minPrice?: number; maxPrice?: number; beds?: number; baths?: number;
  status?: string; sort?: string; picks?: string;
};

export function criteriaFrom(sp: Record<string, string | undefined>): Criteria {
  const num = (v?: string) => (v && !Number.isNaN(Number(v)) ? Number(v) : undefined);
  return {
    area: sp.area?.trim() || undefined, minPrice: num(sp.min), maxPrice: num(sp.max),
    beds: num(sp.beds), baths: num(sp.baths), status: sp.status || undefined, sort: sp.sort || undefined, picks: sp.picks || undefined,
  };
}

export function criteriaToQuery(c: Criteria) {
  const q = new URLSearchParams();
  if (c.area) q.set("area", c.area);
  if (c.minPrice) q.set("min", String(c.minPrice));
  if (c.maxPrice) q.set("max", String(c.maxPrice));
  if (c.beds) q.set("beds", String(c.beds));
  if (c.baths) q.set("baths", String(c.baths));
  if (c.status) q.set("status", c.status);
  if (c.sort) q.set("sort", c.sort);
  return q;
}

export function describeCriteria(c: Criteria) {
  const money = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1000)}K`);
  const parts = [
    c.area,
    c.minPrice && c.maxPrice ? `${money(c.minPrice)}–${money(c.maxPrice)}` : c.maxPrice ? `under ${money(c.maxPrice)}` : c.minPrice ? `over ${money(c.minPrice)}` : null,
    c.beds ? `${c.beds}+ beds` : null,
    c.baths ? `${c.baths}+ baths` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "All homes";
}

export const LISTING_CARD_COLUMNS =
  "listing_key,listing_id,source,standard_status,list_price,close_price,unparsed_address,city,postal_code,subdivision_name,latitude,longitude,bedrooms_total,bathrooms_total_integer,living_area,primary_photo_url,list_office_name,list_agent_full_name,internet_address_display_yn,on_market_date,close_date,days_on_market";

export type ListingCard = {
  listing_key: string; listing_id: string | null; source: string; standard_status: string | null;
  list_price: number | null; close_price: number | null; unparsed_address: string | null; city: string | null;
  postal_code: string | null; subdivision_name: string | null; latitude: number | null; longitude: number | null;
  bedrooms_total: number | null; bathrooms_total_integer: number | null; living_area: number | null;
  primary_photo_url: string | null; list_office_name: string | null; list_agent_full_name: string | null;
  internet_address_display_yn: boolean; on_market_date: string | null; close_date: string | null; days_on_market: number | null;
};

export async function searchListings(db: SupabaseClient, c: Criteria, limit = 60) {
  let q = db.from("listings").select(LISTING_CARD_COLUMNS);
  if (c.status === "Closed") q = q.eq("standard_status", "Closed");
  else if (c.status) q = q.eq("standard_status", c.status);
  else q = q.in("standard_status", ["Active", "Coming Soon"]);
  if (c.area) {
    const a = c.area.replace(/[%,()]/g, "");
    q = q.or(`city.ilike.%${a}%,subdivision_name.ilike.%${a}%,postal_code.eq.${a}`);
  }
  if (c.minPrice) q = q.gte("list_price", c.minPrice);
  if (c.maxPrice) q = q.lte("list_price", c.maxPrice);
  if (c.beds) q = q.gte("bedrooms_total", c.beds);
  if (c.baths) q = q.gte("bathrooms_total_integer", c.baths);
  if (c.sort === "price_asc") q = q.order("list_price", { ascending: true });
  else if (c.sort === "price_desc") q = q.order("list_price", { ascending: false });
  else q = q.order("on_market_date", { ascending: false, nullsFirst: false });
  const { data } = await q.limit(limit);
  return (data ?? []) as ListingCard[];
}

// The address a client may see. MLS rules let a seller hide the street address online.
export function shownAddress(l: { unparsed_address: string | null; city: string | null; internet_address_display_yn: boolean }) {
  if (!l.internet_address_display_yn) return l.city ? `Address withheld · ${l.city}` : "Address withheld";
  return [l.unparsed_address, l.city].filter(Boolean).join(", ");
}
