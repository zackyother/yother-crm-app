import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import {
  criteriaFrom, criteriaToQuery, describeCriteria, getMlsSettings, LISTING_CARD_COLUMNS, searchListings, shownAddress,
  type Criteria, type ListingCard,
} from "@/lib/mls";
import { IdxFooter, ListingCredit, ListingPhoto, SampleBadge, StatusBadge } from "@/components/idx";
import { PortalTabs } from "@/components/portal-tabs";
import ListingMap, { type Pin } from "./listing-map";
import { deleteSearch, saveSearch } from "./actions";
import { Reactions } from "./reactions";

const money = (v: number | null) => (v == null ? "Price on request" : v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));
const tag = (v: number | null) => (v == null ? "—" : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : `$${Math.round(v / 1000)}K`);
const PRICES = [150000, 200000, 250000, 300000, 350000, 400000, 450000, 500000, 600000, 700000, 800000, 1000000];

type SP = Record<string, string | undefined>;

// Homes: map + list search over the MLS listings table, with like / pass and saved searches.
// Reads only from our own listings table, so it works the same with sample data or the live feed.
export default async function Homes({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login?next=/homes");

  const c = criteriaFrom(sp);
  const view = sp.view === "map" ? "map" : "list";
  const [{ data: profile }, settings, { data: deals }] = await Promise.all([
    sb.from("profiles").select("contact_id, role").eq("id", user.id).single(),
    getMlsSettings(sb),
    sb.from("deals").select("kind,status").in("status", ["active", "closed"]).order("status").limit(1), // closed deals keep the Home and Documents tabs
  ]);
  const contactId = profile?.contact_id as string | null;
  const isAgent = profile?.role === "agent";

  const [{ data: reactions }, { data: searches }] = await Promise.all([
    contactId ? sb.from("listing_reactions").select("listing_key, reaction").eq("contact_id", contactId) : Promise.resolve({ data: [] as { listing_key: string; reaction: string }[] }),
    contactId ? sb.from("saved_searches").select("id, name, criteria").eq("contact_id", contactId).order("created_at") : Promise.resolve({ data: [] as { id: string; name: string; criteria: Criteria }[] }),
  ]);
  const mine = new Map((reactions ?? []).map((r) => [r.listing_key, r.reaction]));

  let homes: ListingCard[];
  if (c.picks === "like" || c.picks === "pass") {
    const keys = [...mine].filter(([, r]) => r === c.picks).map(([k]) => k);
    const { data } = keys.length ? await sb.from("listings").select(LISTING_CARD_COLUMNS).in("listing_key", keys) : { data: [] };
    homes = (data ?? []) as ListingCard[];
  } else {
    homes = (await searchListings(sb, c)).filter((h) => mine.get(h.listing_key) !== "pass");
  }

  const query = criteriaToQuery(c);
  const here = (extra: Record<string, string>) => {
    const q = new URLSearchParams(query);
    if (c.picks) q.set("picks", c.picks);
    if (view === "map") q.set("view", "map");
    for (const [k, v] of Object.entries(extra)) { if (v) q.set(k, v); else q.delete(k); }
    const s = q.toString();
    return s ? `/homes?${s}` : "/homes";
  };
  const back = here({});
  const loved = [...mine.values()].filter((r) => r === "like").length;
  const passed = [...mine.values()].filter((r) => r === "pass").length;
  const sampleOnly = homes.length > 0 && homes.every((h) => h.source === "sample");
  const filtered = !!(c.area || c.minPrice || c.maxPrice || c.beds || c.baths || c.status);
  const alreadySaved = (searches ?? []).some((s) => criteriaToQuery(s.criteria as Criteria).toString() === query.toString());

  const pins: Pin[] = homes.filter((h) => h.latitude && h.longitude).map((h) => ({
    key: h.listing_key, lat: h.latitude!, lng: h.longitude!, label: tag(h.list_price),
    title: `${money(h.list_price)}`, sub: `${[h.bedrooms_total && `${h.bedrooms_total} bd`, h.bathrooms_total_integer && `${h.bathrooms_total_integer} ba`].filter(Boolean).join(" · ")} · ${shownAddress(h)}`,
    reaction: mine.get(h.listing_key),
  }));

  return (
    <div className="p-shell">
      <header className="p-head">
        <div><h1>Homes</h1><span className="p-sub">Tap ♥ on the ones you like. Zack sees your picks.</span></div>
        <span className="p-avatar sm" aria-hidden="true">ZY</span>
      </header>
      <main className="p-main">
        {isAgent && <p className="p-note">You&rsquo;re viewing as Zack. Likes and saved searches are saved by signed-in clients.</p>}

        {!!searches?.length && (
          <div className="h-chips" aria-label="Your saved searches">
            {searches.map((s) => (
              <span key={s.id} className="h-chip">
                <Link href={`/homes?${criteriaToQuery(s.criteria as Criteria)}`}>{s.name}</Link>
                <form action={deleteSearch}><input type="hidden" name="id" value={s.id} /><button className="link" aria-label={`Remove saved search ${s.name}`}>×</button></form>
              </span>
            ))}
          </div>
        )}

        <details className="p-card h-filters">
          <summary><span><b>{describeCriteria(c)}</b><span className="p-sub"> · {homes.length} {homes.length === 1 ? "home" : "homes"}</span></span><span className="h-edit">Filters</span></summary>
          <form className="h-form">
            <label>City, neighborhood or ZIP<input name="area" defaultValue={c.area ?? ""} placeholder="Madison, Hampton Cove, 35758" /></label>
            <div className="h-two">
              <label>Min price<select name="min" defaultValue={c.minPrice ?? ""}><option value="">No min</option>{PRICES.map((p) => <option key={p} value={p}>{tag(p)}</option>)}</select></label>
              <label>Max price<select name="max" defaultValue={c.maxPrice ?? ""}><option value="">No max</option>{PRICES.map((p) => <option key={p} value={p}>{tag(p)}</option>)}</select></label>
              <label>Beds<select name="beds" defaultValue={c.beds ?? ""}><option value="">Any</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}+</option>)}</select></label>
              <label>Baths<select name="baths" defaultValue={c.baths ?? ""}><option value="">Any</option>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}+</option>)}</select></label>
              <label>Status<select name="status" defaultValue={c.status ?? ""}>
                <option value="">For sale + coming soon</option><option value="Active">For sale</option><option value="Coming Soon">Coming soon</option><option value="Pending">Pending</option>
                {settings.show_sold && <option value="Closed">Recently sold</option>}
              </select></label>
              <label>Sort<select name="sort" defaultValue={c.sort ?? ""}><option value="">Newest</option><option value="price_asc">Price, low to high</option><option value="price_desc">Price, high to low</option></select></label>
            </div>
            {view === "map" && <input type="hidden" name="view" value="map" />}
            <div className="p-actions"><Link className="p-btn2" href="/homes">Clear</Link><button className="p-btn">Show homes</button></div>
          </form>
        </details>

        <div className="h-bar">
          <div className="h-seg" role="group" aria-label="View">
            <Link className={view === "list" ? "on" : ""} href={here({ view: "" })}>List</Link>
            <Link className={view === "map" ? "on" : ""} href={here({ view: "map" })}>Map</Link>
          </div>
          <div className="h-seg" role="group" aria-label="Show">
            <Link className={!c.picks ? "on" : ""} href={here({ picks: "" })}>All</Link>
            <Link className={c.picks === "like" ? "on" : ""} href={here({ picks: "like" })}>♥ {loved}</Link>
            <Link className={c.picks === "pass" ? "on" : ""} href={here({ picks: "pass" })}>Passed {passed}</Link>
          </div>
        </div>

        {contactId && filtered && !c.picks && !alreadySaved && (
          <form action={saveSearch} className="h-save">
            {[...query.entries()].map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <span className="p-sub">Want a text when new homes match?</span>
            <button className="p-btn2 p-btn-sm">Save this search</button>
          </form>
        )}

        {view === "map" && <ListingMap pins={pins} />}

        {!homes.length && (
          <section className="p-card h-empty">
            <h2>{c.picks === "like" ? "No favorites yet" : c.picks === "pass" ? "Nothing passed on" : "No homes match yet"}</h2>
            <p className="p-body">{c.picks ? "Tap ♥ on a home and it lands here, so Zack knows what you love." : "Try a wider price range or another area. New listings show up here as soon as they hit the market."}</p>
          </section>
        )}

        <div className="h-list">
          {homes.map((h) => <HomeCard key={h.listing_key} h={h} reaction={mine.get(h.listing_key)} canReact={!!contactId} back={back} />)}
        </div>

        <IdxFooter settings={settings} sampleOnly={sampleOnly} />
      </main>
      <PortalTabs current="homes" selling={deals?.[0]?.kind === "sell" && deals?.[0]?.status === "active"} hasDeal={!!deals?.length} />
    </div>
  );
}

function HomeCard({ h, reaction, canReact, back }: { h: ListingCard; reaction?: string | null; canReact: boolean; back: string }) {
  const sold = h.standard_status === "Closed";
  const facts = [h.bedrooms_total && `${h.bedrooms_total} bd`, h.bathrooms_total_integer && `${h.bathrooms_total_integer} ba`, h.living_area && `${Number(h.living_area).toLocaleString()} sq ft`].filter(Boolean).join(" · ");
  const isNew = !sold && h.days_on_market != null && h.days_on_market <= 7;
  return (
    <article className={`h-card${reaction === "like" ? " is-liked" : ""}`}>
      <Link href={`/homes/${encodeURIComponent(h.listing_key)}`} className="h-card-link">
        <div className="h-photo-wrap">
          <ListingPhoto url={h.primary_photo_url} alt={shownAddress(h)} />
          <div className="h-badges"><StatusBadge status={h.standard_status} />{isNew && <span className="h-badge h-badge-new">New</span>}{h.source === "sample" && <SampleBadge />}</div>
        </div>
        <div className="h-info">
          <span className="h-price">{money(sold ? h.close_price ?? h.list_price : h.list_price)}</span>
          <span className="h-facts">{facts}</span>
          <span className="h-addr">{shownAddress(h)}</span>
          {h.subdivision_name && <span className="p-sub">{h.subdivision_name}</span>}
        </div>
      </Link>
      <div className="h-card-foot">
        <ListingCredit office={h.list_office_name} sample={h.source === "sample"} />
        {canReact && <Reactions listingKey={h.listing_key} reaction={reaction} back={back} />}
      </div>
    </article>
  );
}
