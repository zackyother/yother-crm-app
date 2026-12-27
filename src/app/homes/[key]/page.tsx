import { notFound, redirect } from "next/navigation";
import { need, signedIn, signInCookie, supabaseServer } from "@/lib/supabase-server";
import { getMlsSettings, LISTING_CARD_COLUMNS, listingCards, shownAddress, type ListingCard } from "@/lib/mls";
import { IdxFooter, ListingCredit, SampleBadge, StatusBadge } from "@/components/idx";
import { PortalTabs } from "@/components/portal-tabs";
import { TrackView } from "@/components/track";
import { toursDeal } from "@/lib/tours-tab";
import { Assistant } from "@/components/assistant";
import { assistantInfo } from "@/lib/assistant/info";
import { loadSettings } from "@/lib/assistant/settings";
import { HomeCard } from "../home-card";
import { money } from "../format";
import { actionWords } from "@/lib/snap";
import { offerDeals, offerFor } from "@/lib/snap-context";
import { who } from "@/lib/snap-wording";
import { AskButtons, Gallery, MiniMap, MyPicture, Payment } from "./detail";

// Only what the page shows. The listing row also holds the feed's full record, with notes meant for agents.
const DETAIL_COLUMNS = `${LISTING_CARD_COLUMNS},property_type,property_sub_type,year_built,county_or_parish,bathrooms_full,bathrooms_half,public_remarks`;
type Listing = ListingCard & { property_type: string | null; property_sub_type: string | null; year_built: number | null; county_or_parish: string | null; bathrooms_full: number | null; bathrooms_half: number | null; public_remarks: string | null };

// One home: photo gallery, the key facts, open houses, a payment estimate, where it is, similar
// homes nearby, "Ask Zack about this home", and the listing credit and MLS disclaimer.
export default async function HomeDetail({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ theme?: string }> }) {
  const { key: raw } = await params;
  const { theme } = await searchParams;
  const key = decodeURIComponent(raw);
  const signInUrl = `/login?next=/homes/${encodeURIComponent(key)}`;
  if (!(await signInCookie())) redirect(signInUrl);
  const sb = await supabaseServer();

  // A client's sign-in reads only their own hearts and pictures, so these don't have to wait to learn
  // who they are; Zack's reads everyone's, and his own look uses none of them.
  const [{ user, me: profile }, l, { data: media }, { data: opens }, settings, { data: deals }, { data: reactions }, { data: pictures }, toursFor] = await Promise.all([
    signedIn(),
    need(sb.from("listings").select(DETAIL_COLUMNS).eq("listing_key", key).maybeSingle()).then((r) => r as unknown as Listing | null),
    sb.from("listing_media").select("media_url, short_description").eq("listing_key", key).order("sort").limit(60),
    sb.from("open_houses").select("start_at, end_at").eq("listing_key", key).gte("end_at", new Date().toISOString()).order("start_at").limit(3),
    getMlsSettings(sb),
    sb.from("deals").select("kind,status").in("status", ["active", "closed"]).order("status").limit(5),
    sb.from("listing_reactions").select("listing_key, reaction, contact_id"),
    sb.from("home_pictures").select("id, contact_id").eq("listing_key", key),
    toursDeal(sb),
    loadSettings(sb),
  ]);
  if (!user) redirect(signInUrl);
  if (!l) notFound();
  const contactId = profile?.contact_id ?? null;
  const canReact = !!contactId && profile?.role !== "agent";
  const mine = (reactions ?? []).filter((r) => !!contactId && r.contact_id === contactId);
  const picture = canReact ? (pictures ?? []).find((p) => p.contact_id === contactId) : null;
  const [similarRows, offerDealRows, helper] = await Promise.all([
    l.list_price && l.city
      ? listingCards(sb, (q) => q.eq("city", l.city).in("standard_status", ["Active", "Coming Soon"]).neq("listing_key", key)
          .gte("list_price", Math.round(l.list_price! * 0.8)).lte("list_price", Math.round(l.list_price! * 1.2)).order("listing_key").limit(9))
      : [],
    offerDeals(sb, canReact ? contactId : null),
    assistantInfo(sb, { user, page: "listing", client: canReact, homesOpen: true }),
  ]);
  const w = actionWords(l.standard_status), me = who(settings);
  const offer = offerFor({ listing_key: l.listing_key, address: l.unparsed_address, agent: l.list_agent_full_name, office: l.list_office_name }, offerDealRows, settings, me, w.backup);
  const picks = new Map(mine.map((r) => [r.listing_key, r.reaction as "like" | "pass"]));
  const similar = similarRows.filter((h) => picks.get(h.listing_key) !== "pass").slice(0, 6);

  const address = shownAddress(l);
  const photos = media?.length ? media.map((m) => ({ url: m.media_url as string, caption: m.short_description as string | null }))
    : l.primary_photo_url ? [{ url: l.primary_photo_url as string, caption: null }] : [];
  const sold = l.standard_status === "Closed";
  const land = l.home_type === "land";
  const price = sold ? l.close_price ?? l.list_price : l.list_price;
  const cut = !sold && l.original_list_price && l.list_price && l.list_price < l.original_list_price ? l.original_list_price - l.list_price : 0;
  const perSqft = !land && price && l.living_area ? Math.round(price / l.living_area) : null;
  const facts: [string, string | null][] = [
    ["Home type", l.property_sub_type ?? l.property_type],
    ["Year built", l.year_built?.toString() ?? null],
    ["Lot", l.lot_size_acres ? `${l.lot_size_acres} acres` : null],
    ["Price per sq ft", perSqft ? `$${perSqft}` : null],
    ["Neighborhood", l.subdivision_name],
    [sold ? "Sold on" : "Time on market", sold ? l.close_date : l.standard_status === "Coming Soon" ? "Coming soon" : l.days_on_market != null ? `${l.days_on_market} ${l.days_on_market === 1 ? "day" : "days"}` : null],
    ["County", l.county_or_parish],
    ["MLS #", l.listing_id],
  ];
  const fmtRange = (a: string, b: string | null) => {
    const o = { timeZone: "America/Chicago" } as const;
    const day = new Date(a).toLocaleDateString("en-US", { ...o, weekday: "long", month: "short", day: "numeric" });
    const t = (x: string) => new Date(x).toLocaleTimeString("en-US", { ...o, hour: "numeric", minute: "2-digit" });
    return `${day}, ${t(a)}${b ? ` to ${t(b)}` : ""}`;
  };

  return (
    <div className="p-shell hd" data-theme={theme === "dark" || theme === "light" ? theme : undefined}>
      {profile?.role !== "agent" && <TrackView action="listing" refId={l.listing_key} />}
      <div className="hd-wrap">
        {photos.length ? (
          <Gallery photos={photos} address={address} listingKey={l.listing_key} reaction={picks.get(l.listing_key) ?? null} canReact={canReact} />
        ) : (
          <div className="hd-gal"><div className="h-photo h-photo-empty" style={{ aspectRatio: "3/2" }}><span>Photos coming</span></div></div>
        )}
        <main className="hd-main">
          <div className="hd-cols">
            <div className="hd-cols-main" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <section className="p-card">
                <div className="hd-tags">
                  <StatusBadge status={l.standard_status} />
                  {l.source === "sample" && <SampleBadge />}
                  {cut > 0 && <span className="h-badge h-badge-new">Price cut {money(cut)}</span>}
                </div>
                <span className="hd-price">{money(price)}</span>
                {cut > 0 && <span className="p-sub">Was {money(l.original_list_price)}</span>}
                {!land && (
                  <div className="hd-keys">
                    <div><b>{l.bedrooms_total ?? "—"}</b><span>beds</span></div>
                    <div><b>{l.bathrooms_total_integer ?? "—"}</b><span>{l.bathrooms_half ? `baths (${l.bathrooms_full} full, ${l.bathrooms_half} half)` : "baths"}</span></div>
                    <div><b>{l.living_area ? Number(l.living_area).toLocaleString() : "—"}</b><span>sq ft</span></div>
                  </div>
                )}
                <p className="hd-addr">{address}{l.postal_code && l.internet_address_display_yn ? ` ${l.postal_code}` : ""}</p>
                <ListingCredit office={l.list_office_name} agent={l.list_agent_full_name} sample={l.source === "sample"} />
              </section>

              {!!opens?.length && (
                <section className="p-note"><span><b>Open house</b><br />{opens.map((o) => fmtRange(o.start_at, o.end_at)).join(" · ")}</span></section>
              )}

              {l.public_remarks && <section className="p-card"><h2>About this home</h2><p className="p-body">{l.public_remarks}</p></section>}

              <section className="p-card"><h2>Facts</h2>
                <div className="hd-facts">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
              </section>

              {picture && <MyPicture id={picture.id as string} agent={me.agent} />}

              {helper && <Assistant info={helper} look="card" home={l.listing_key} />}

              {l.latitude && l.longitude && l.internet_address_display_yn && (
                <section className="p-card"><h2>Where it is</h2><MiniMap lat={Number(l.latitude)} lng={Number(l.longitude)} /></section>
              )}
            </div>
            <aside className="hd-side">
              <AskButtons listingKey={l.listing_key} address={address} canAsk={!!contactId && profile?.role !== "agent"} sold={sold} reaction={picks.get(l.listing_key) ?? null} canReact={canReact}
                offer={sold || offer.theirs ? null : { who: me, backup: w.backup, label: w.offer, notes: offer.notes, fine: offer.fine }} />
              {!sold && price && !land ? <Payment price={Number(price)} /> : null}
            </aside>
          </div>

          {!!similar.length && (
            <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h2 style={{ margin: 0 }}>Similar homes in {l.city}</h2>
              <div className="hd-similar">
                {similar.map((h) => <HomeCard key={h.listing_key} h={h} reaction={picks.get(h.listing_key)} canReact={false} />)}
              </div>
            </section>
          )}

          <IdxFooter settings={settings} sampleOnly={l.source === "sample"} />
        </main>
      </div>
      <PortalTabs current="homes" selling={!!deals?.some((d) => d.kind === "sell" && d.status === "active")} tours={canReact && toursFor} hasDeal={!!deals?.length} />
    </div>
  );
}
