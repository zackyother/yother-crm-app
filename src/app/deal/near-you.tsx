import { cache } from "react";
import Link from "next/link";
import type { supabaseServer } from "@/lib/supabase-server";
import { getMlsSettings, shownAddress } from "@/lib/mls";
import { ListingPhoto, SampleBadge, StatusBadge } from "@/components/idx";
import { Icon, ICON, ZACK_SMS } from "./card-bits";
import { MarketTip } from "./home-hub";

// "Homes for sale and recently sold near you" on a seller's RE Dashboard (Zack, Dec 22: "For
// active listings ... keep information that would be helpful and useful in front of the clients").
// A seller sees their competition (price, size, price per sq ft, days on market, price cuts) and,
// when Zack's MLS settings allow sold data, what sold nearby in the last 90 days (sold price,
// sold vs list, days on market), with one plain line comparing their own price.
//
// Data comes from the listings table: sample homes on the test site, ValleyMLS homes once the
// feed is connected. Sold homes are only readable by signed-in users and only when
// mls_settings.show_sold is on (database rule in migration 0007), so this page never shows sold
// data the agreement doesn't allow. Every home carries its listing office; the MLS notice sits
// under the section. Items to confirm against ValleyMLS's IDX/VOW rules: PROTOTYPE_GAPS.md.

type SB = Awaited<ReturnType<typeof supabaseServer>>;
type Row = {
  listing_key: string; source: string; standard_status: string | null; list_price: number | null; original_list_price: number | null;
  close_price: number | null; close_date: string | null; unparsed_address: string | null; city: string | null; subdivision_name: string | null;
  latitude: number | null; longitude: number | null; bedrooms_total: number | null; bathrooms_total_integer: number | null;
  living_area: number | null; home_type: string | null; primary_photo_url: string | null; list_office_name: string | null;
  internet_address_display_yn: boolean; days_on_market: number | null; on_market_date: string | null;
};
const COLS = "listing_key,source,standard_status,list_price,original_list_price,close_price,close_date,unparsed_address,city,subdivision_name,latitude,longitude,bedrooms_total,bathrooms_total_integer,living_area,home_type,primary_photo_url,list_office_name,internet_address_display_yn,days_on_market,on_market_date";

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const k = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`);
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
const ppsf = (price: number | null, sqft: number | null) => (price && sqft ? Math.round(Number(price) / Number(sqft)) : null);
const miles = (a: { latitude: number | null; longitude: number | null }, b: { latitude: number | null; longitude: number | null }) => {
  if (a.latitude == null || a.longitude == null || b.latitude == null || b.longitude == null) return null;
  const r = Math.PI / 180, dLat = (b.latitude - a.latitude) * r, dLon = (b.longitude - a.longitude) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
};
export const dom = (r: Row) => r.days_on_market ?? (r.on_market_date ? Math.max(0, Math.round((Date.now() - new Date(`${r.on_market_date}T12:00:00Z`).getTime()) / 86400000)) : null);

// The listing behind this deal. The Home tab's photo and status come from it too.
export const ownListing = cache(async (sb: SB, key: string) => (await sb.from("listings").select(COLS).eq("listing_key", key).maybeSingle()).data as Row | null);

export async function NearYou({ sb, deal }: { sb: SB; deal: { listing_key: string | null; market_area: string | null; price: number | null; address: string | null } }) {
  const [settings, mine] = await Promise.all([getMlsSettings(sb), deal.listing_key ? ownListing(sb, deal.listing_key) : null]);
  const price = Number(mine?.list_price ?? deal.price ?? 0) || null;
  const city = mine?.city ?? deal.market_area;
  if (!mine?.latitude && !city) return null;

  // Nearby: a box about 3 miles around their home when we know where it is, else the same town.
  // Similar: same kind of home, within 25% of their price. Widened if that leaves too few.
  const since = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const base = (statuses: string[]): any => {
    let q = sb.from("listings").select(COLS).in("standard_status", statuses).neq("listing_key", deal.listing_key ?? "__none__");
    if (mine?.latitude != null && mine.longitude != null) {
      q = q.gte("latitude", mine.latitude - 0.045).lte("latitude", mine.latitude + 0.045).gte("longitude", mine.longitude - 0.055).lte("longitude", mine.longitude + 0.055);
    } else if (city) q = q.ilike("city", city);
    return q;
  };
  const [{ data: forSaleAll }, { data: soldAll }] = await Promise.all([
    base(["Active", "Coming Soon"]).limit(200),
    settings.show_sold ? base(["Closed"]).gte("close_date", since).order("close_date", { ascending: false }).limit(200) : Promise.resolve({ data: [] }),
  ]);
  const similar = (rows: Row[], priceOf = (r: Row) => r.list_price) => {
    const tight = rows.filter((r) => (!mine?.home_type || !r.home_type || r.home_type === mine.home_type)
      && (!price || !priceOf(r) || Math.abs(Number(priceOf(r)) - price) <= price * 0.25));
    return tight.length >= 3 ? tight : rows;
  };
  const byDistance = (rows: Row[]) => rows.map((r) => ({ r, mi: mine ? miles(mine, r) : null }))
    .sort((a, b) => (a.mi ?? 99) - (b.mi ?? 99));
  const forSale = byDistance(similar((forSaleAll ?? []) as Row[]));
  const sold = byDistance(similar((soldAll ?? []) as Row[], (r) => r.close_price ?? r.list_price))
    .sort((a, b) => String(b.r.close_date).localeCompare(String(a.r.close_date)));
  if (!forSale.length && !sold.length) return null;

  // The plain comparison line.
  const minePpsf = ppsf(price, mine?.living_area ?? null);
  const askPpsf = median(forSale.map((x) => ppsf(x.r.list_price, x.r.living_area)).filter((n): n is number => !!n));
  const soldPpsf = median(sold.map((x) => ppsf(x.r.close_price, x.r.living_area)).filter((n): n is number => !!n));
  const soldRatio = median(sold.filter((x) => x.r.close_price && x.r.list_price).map((x) => Number(x.r.close_price) / Number(x.r.list_price)));
  const soldDom = median(sold.map((x) => dom(x.r)).filter((n): n is number => n != null));
  const lines: string[] = [];
  if (minePpsf && askPpsf) lines.push(`Yours is listed at $${minePpsf} per sq ft. Similar homes for sale nearby ask a middle of $${askPpsf} per sq ft.`);
  else if (askPpsf) lines.push(`Similar homes for sale nearby ask a middle of $${askPpsf} per sq ft.`);
  if (soldPpsf) lines.push(`Homes that sold in the last 90 days went for a middle of $${soldPpsf} per sq ft${soldRatio ? `, about ${Math.round(soldRatio * 100)}% of their list price` : ""}${soldDom != null ? `, in about ${soldDom} days` : ""}.`);
  const sample = [...forSale, ...sold].some((x) => x.r.source === "sample");

  return (
    <section className="p-card ny" aria-labelledby="ny-h">
      <div className="ny-head">
        <span className="c-empty-ic"><Icon d={ICON.search} size={20} /></span>
        <div><h2 id="ny-h">Homes near yours</h2><span className="p-sub">{settings.show_sold ? "For sale now, and sold in the last 90 days" : "For sale now"}{mine?.latitude != null ? ", within about 3 miles" : city ? `, in ${city}` : ""}</span></div>
        <MarketTip />
      </div>
      {!!lines.length && <p className="ny-sum">{lines.join(" ")}</p>}

      {!!forSale.length && <List title="For sale now" count={forSale.length} items={forSale} kind="sale" />}
      {!!sold.length && <List title="Sold in the last 90 days" count={sold.length} items={sold} kind="sold" />}

      <div className="ny-foot">
        <Link className="p-btn2 ny-map" href={`/homes${city ? `?area=${encodeURIComponent(city)}` : ""}`}><Icon d={ICON.search} size={16} /> See them on the map</Link>
        <a className="c-reply" href={`${ZACK_SMS}?&body=${encodeURIComponent("Hi Zack, what do the homes near mine mean for my price? ")}`}>Ask Zack what this means for your price</a>
      </div>
      <p className="p-fine ny-fine">
        {sample && <><b>Sample homes for testing.</b> Real homes show here once the {settings.mls_name} feed is connected. </>}
        Per-sq-ft and sold-to-list figures are worked out from the listing data, not appraisals. {settings.idx_disclaimer}
      </p>
    </section>
  );
}

function List({ title, count, items, kind }: { title: string; count: number; items: { r: Row; mi: number | null }[]; kind: "sale" | "sold" }) {
  const first = items.slice(0, 3);
  const rest = items.slice(3, 12);
  return (
    <div className="ny-list">
      <div className="ny-list-h"><b>{title}</b><span className="p-sub">{count} {count === 1 ? "home" : "homes"}</span></div>
      <ul>{first.map((x) => <Home key={x.r.listing_key} {...x} kind={kind} />)}</ul>
      {!!rest.length && (
        <details className="ny-more">
          <summary>Show {rest.length} more</summary>
          <ul>{rest.map((x) => <Home key={x.r.listing_key} {...x} kind={kind} />)}</ul>
        </details>
      )}
    </div>
  );
}

function Home({ r, mi, kind }: { r: Row; mi: number | null; kind: "sale" | "sold" }) {
  const d = dom(r);
  const cut = kind === "sale" && r.original_list_price && r.list_price && Number(r.original_list_price) > Number(r.list_price) ? Number(r.original_list_price) - Number(r.list_price) : 0;
  const shownPrice = kind === "sold" ? r.close_price ?? r.list_price : r.list_price;
  const per = ppsf(shownPrice, r.living_area);
  const vsList = kind === "sold" && r.close_price && r.list_price ? Math.round((Number(r.close_price) / Number(r.list_price)) * 100) : null;
  const soldOn = r.close_date ? new Date(`${r.close_date}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }) : null;
  return (
    <li>
      <Link href={`/homes/${encodeURIComponent(r.listing_key)}`} className="ny-home">
        <ListingPhoto url={r.primary_photo_url} alt={shownAddress(r)} className="ny-img" />
        <span className="ny-txt">
          <span className="ny-top">
            <b>{shownPrice ? money(Number(shownPrice)) : "Price not shown"}</b>
            {kind === "sold" ? <span className="h-badge h-badge-closed">Sold{soldOn ? ` ${soldOn}` : ""}</span> : r.standard_status !== "Active" && <StatusBadge status={r.standard_status} />}
            {cut > 0 && <span className="ny-cut">Cut {k(cut)}</span>}
            {r.source === "sample" && <SampleBadge />}
          </span>
          <span className="ny-facts">{[r.bedrooms_total != null && `${r.bedrooms_total} bd`, r.bathrooms_total_integer != null && `${r.bathrooms_total_integer} ba`, r.living_area && `${Number(r.living_area).toLocaleString()} sq ft`, per && `$${per}/sq ft`].filter(Boolean).join(" · ")}</span>
          <span className="ny-facts">{[vsList && `${vsList}% of list`, d != null && `${d} ${d === 1 ? "day" : "days"} on market`, mi != null && `${mi < 0.1 ? "next door" : `${mi.toFixed(1)} mi away`}`].filter(Boolean).join(" · ")}</span>
          <span className="ny-addr">{shownAddress(r)}</span>
          <span className="h-credit">{r.source === "sample" ? "Sample listing · not a real home" : r.list_office_name ? `Listing courtesy of ${r.list_office_name}` : ""}</span>
        </span>
      </Link>
    </li>
  );
}
