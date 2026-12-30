import Link from "next/link";
import { redirect } from "next/navigation";
import { need, signedIn, signInCookie, supabaseServer } from "@/lib/supabase-server";
import { criteriaFromSaved, describeCriteria, getMlsSettings, homesLoaded, LISTING_CARD_COLUMNS, OPEN_STATUSES, placesIn, shownAddress, type ListingCard } from "@/lib/mls";
import { homeOnOffer, sameHome, sortOffers } from "@/lib/buying";
import { OFFER_STATE } from "@/lib/buying-wording";
import { afterTap, chosen, COMPARE, factRows, fitOf, MOST, type Home, type Row } from "@/lib/compare";
import { say, who } from "@/lib/snap-wording";
import { Avatar, dashboardName, Icon, ICON, isAhead, tileParts } from "@/app/deal/card-bits";
import { IdxFooter, ListingCredit, ListingPhoto, SampleBadge, StatusBadge } from "@/components/idx";
import { PortalTabs } from "@/components/portal-tabs";
import { TrackView } from "@/components/track";
import { toursDeal } from "@/lib/tours-tab";
import { CompareAsk } from "./ask";
import "./compare.css";

export const metadata = { title: `${COMPARE.title} · Zack Yother` };

type Saved = ListingCard & Home;
type Tour = { listing_key: string | null; tour_at: string | null };
type Offer = { label: string | null; status: string; deals: { address: string | null } | null };
const FEW = 8;   // choices in view before the rest fold away
const when = (at: string) => { const t = tileParts(at); return [t.weekday, `${t.month} ${t.day}`, isAhead(at) ? t.time : null].filter(Boolean).join(", "); };
const street = (h: Saved) => (h.internet_address_display_yn ? h.unparsed_address ?? shownAddress(h) : shownAddress(h));

// Two or three saved homes side by side (prototype "bcompare"). Everything comes from the listings, the
// client's own hearts and search, and the tours and offers on their own purchase. Which homes are
// compared lives in the address, so there's nothing to save and Back works.
export default async function Compare({ searchParams }: { searchParams: Promise<{ h?: string; theme?: string }> }) {
  const { h: asked, theme } = await searchParams;
  if (!(await signInCookie())) redirect("/login?next=/homes/compare");
  const sb = await supabaseServer();
  const [{ user, me }, settings, inventory, toursFor] = await Promise.all([signedIn(), getMlsSettings(sb), homesLoaded(sb), toursDeal(sb)]);
  if (!user) redirect("/login?next=/homes/compare");
  if (!inventory) redirect("/homes");   // no homes in the search yet (live site before the feed)
  const isAgent = me?.role === "agent", contactId = isAgent ? null : me?.contact_id ?? null, w = who(settings);
  const S = (l: string, more?: Record<string, string>) => say(l, w, more);

  // The agent's sign-in reads everyone's, so nothing is asked for on his own look.
  const nothing = Promise.resolve([] as never[]);
  const [hearts, searches, tours, offers, { data: deals }, { data: firstName }] = await Promise.all([
    contactId ? need(sb.from("listing_reactions").select(`created_at,listings(${LISTING_CARD_COLUMNS},year_built)`).eq("contact_id", contactId).eq("reaction", "like").order("created_at", { ascending: false }).order("listing_key").limit(200)) : nothing,
    contactId ? need(sb.from("saved_searches").select("criteria").eq("contact_id", contactId).order("created_at", { ascending: false }).limit(1)) : nothing,
    contactId ? need(sb.from("deal_homes").select("listing_key,tour_at,deals!inner(kind,status)").eq("deals.kind", "buy").eq("deals.status", "active").not("listing_key", "is", null).order("tour_at", { nullsFirst: false }).order("id")) : nothing,
    contactId ? need(sb.from("offers").select("label,status,deals!inner(address,kind,status)").eq("deals.kind", "buy").eq("deals.status", "active").order("id")) : nothing,
    sb.from("deals").select("kind,status").in("status", ["active", "closed"]).order("status").limit(5),
    sb.rpc("my_first_name"),
  ]);
  const all = ((hearts ?? []) as unknown as { listings: Saved | null }[]).map((r) => r.listings);
  const saved = all.filter((h): h is Saved => !!h && OPEN_STATUSES.includes(h.standard_status ?? ""));
  const gone = all.length - saved.length;
  const on = chosen(saved.map((h) => h.listing_key), asked), homes = on.map((k) => saved.find((h) => h.listing_key === k)!);
  const n = homes.length, rows = factRows(homes);

  const wish = searches?.[0] ? criteriaFromSaved((searches[0] as { criteria: unknown }).criteria) : null;
  const fits = wish && n > 1 ? homes.map((h) => fitOf(h, wish, wish.area ? placesIn(wish.area) : [])) : [];
  const tourOf = (h: Saved) => {
    const mine = ((tours ?? []) as unknown as Tour[]).filter((t) => t.listing_key === h.listing_key);
    const next = mine.find((t) => t.tour_at && isAhead(t.tour_at)), past = mine.filter((t) => t.tour_at && !isAhead(t.tour_at)).pop();
    return next ? when(next.tour_at!) : past ? `Toured ${when(past.tour_at!)}` : mine.length ? "No time yet" : null;
  };
  const offerOf = (h: Saved) => {
    const mine = ((offers ?? []) as unknown as Offer[]).filter((o) => sameHome(homeOnOffer(o.label, o.deals?.address ?? null), [h], (x) => [x.internet_address_display_yn ? shownAddress(x) : null]));
    const { live, past } = sortOffers(mine), o = live[0] ?? past[0];
    return o ? OFFER_STATE[o.status]?.word ?? null : null;
  };
  const yours = [[S(COMPARE.tour), homes.map(tourOf)], [COMPARE.offer, homes.map(offerOf)]].filter(([, v]) => (v as (string | null)[]).some(Boolean)) as [string, (string | null)[]][];

  const to = (keys: string[]) => `/homes/compare?h=${keys.map(encodeURIComponent).join(",")}`;
  const pill = (h: Saved) => {
    const is = on.includes(h.listing_key), next = afterTap(on, h.listing_key);
    return next ? <Link key={h.listing_key} href={to(next)} scroll={false} replace prefetch={false} className={is ? "on" : ""} aria-current={is ? "true" : undefined}>{is && <Icon d={ICON.check} size={14} />}{street(h)}</Link>
      : <span key={h.listing_key} className="on" aria-current="true"><Icon d={ICON.check} size={14} />{street(h)}</span>;
  };
  const sampleOnly = saved.length > 0 && saved.every((h) => h.source === "sample");

  return (
    <div className="p-shell q-shell cp" data-theme={theme === "dark" || theme === "light" ? theme : undefined}>
      {!isAgent && <TrackView action="homes" />}
      <header className="p-head q-head">
        <Link href="/homes?picks=like" className="q-back" aria-label="Back to your saved homes"><Icon d="M15 5l-7 7 7 7" size={22} /></Link>
        <div className="q-ttl"><span className="c-kicker">{isAgent ? "Client view" : dashboardName(firstName as string | null)}</span><h1>{COMPARE.title}</h1><span className="p-sub">{COMPARE.sub}</span></div>
        <Avatar size="sm" />
      </header>
      <main className="p-main q-main">
        {isAgent && <p className="p-note"><span>{S(COMPARE.agentLook)}</span></p>}
        {isAgent ? null : n < 2 ? (
          <section className="p-card c-empty-sm">
            <span className="c-empty-ic"><Icon d={ICON.home} size={22} /></span>
            <h2>{n ? COMPARE.one : COMPARE.none}</h2>
            <p className="p-sub">{COMPARE.fewSub}</p>
            <Link className="p-btn cp-wide" href="/homes">{COMPARE.browse}</Link>
          </section>
        ) : (<>
          {saved.length > MOST && (
            <section className="p-card cp-pick" aria-labelledby="cp-pick">
              <div><h2 id="cp-pick">{S(COMPARE.pick, { n: String(saved.length) })}</h2><p className="p-sub">{COMPARE.pickSub}</p></div>
              <div className="cp-pills">{saved.slice(0, FEW).map(pill)}</div>
              {saved.length > FEW && <details><summary>{COMPARE.morePicks.replace("{n}", String(saved.length - FEW))}</summary><div className="cp-pills">{saved.slice(FEW).map(pill)}</div></details>}
            </section>
          )}
          <section className="p-card cp-card">
            <table className="cp-t" data-n={n}>
              <caption className="cp-hide">{COMPARE.title}</caption>
              <thead><tr>
                {homes.map((h) => (
                  <th key={h.listing_key} scope="col">
                    <Link href={`/homes/${encodeURIComponent(h.listing_key)}`} className="cp-home">
                      <ListingPhoto url={h.primary_photo_url} alt={street(h)} className="cp-photo" />
                      <b>{street(h)}</b>
                      {h.internet_address_display_yn && h.city && <span className="p-sub">{h.city}</span>}
                    </Link>
                    {(h.standard_status !== "Active" || h.source === "sample") && <span className="cp-badges">{h.standard_status !== "Active" && <StatusBadge status={h.standard_status} />}{h.source === "sample" && <SampleBadge />}</span>}
                  </th>
                ))}
              </tr></thead>
              {rows.map((r) => <Fact key={r.label} r={r} n={n} />)}
              {fits.some((f) => f.length > 0) && (
                <tbody>
                  <tr><th scope="rowgroup" colSpan={n}>{COMPARE.fits} <span className="cp-soft">{describeCriteria(wish!)}</span></th></tr>
                  <tr>{fits.map((f, i) => <td key={i}><ul className="cp-fit">{f.map((x) => <li key={x.label} className={x.ok ? "is-ok" : x.ok === null ? "" : "is-off"}><Icon d={x.ok ? ICON.check : x.ok === null ? "M6 12h12" : "M6 6l12 12M18 6L6 18"} size={13} /><span>{x.label}<span className="cp-hide">{x.ok ? ": yes" : x.ok === null ? ": the listing doesn't say" : ": no"}</span></span></li>)}</ul></td>)}</tr>
                </tbody>
              )}
              {yours.map(([label, values]) => <Fact key={label} r={{ label, values, lead: values.map(() => false) }} n={n} none="None yet" />)}
              <tfoot><tr>{homes.map((h) => <td key={h.listing_key}><ListingCredit office={h.list_office_name} sample={h.source === "sample"} /></td>)}</tr></tfoot>
            </table>
            <p className="p-fine">{rows.some((r) => r.label === "Price per sq ft") && `${COMPARE.perSqft} `}{COMPARE.facts}</p>
          </section>
          <CompareAsk key={on.join()} words={{ take: S(COMPARE.take), sub: S(COMPARE.takeSub), ask: S(COMPARE.ask), sent: S(COMPARE.sent) }} start={S(COMPARE.askBody, { homes: listOf(homes.map(street)) })} />
        </>)}
        {gone > 0 && <p className="p-note"><span>{COMPARE.gone.replace("{n}", String(gone)).replace("{it}", gone === 1 ? "it isn't" : "they aren't")}</span></p>}
        <IdxFooter settings={settings} sampleOnly={sampleOnly} />
      </main>
      <PortalTabs current="homes" selling={!!deals?.some((d) => d.kind === "sell" && d.status === "active")} tours={!isAgent && toursFor} hasDeal={!!deals?.length} />
    </div>
  );
}

// One fact across the homes: its name on a line of its own, so three homes still fit a phone.
function Fact({ r, n, none = COMPARE.notIn }: { r: Row; n: number; none?: string }) {
  return (
    <tbody>
      <tr><th scope="rowgroup" colSpan={n}>{r.label}</th></tr>
      <tr>{r.values.map((v, i) => <td key={i}>{v == null ? <span className="cp-soft">{none}</span> : <b>{v}</b>}{r.lead[i] && <span className="cp-tag">{r.tag}</span>}</td>)}</tr>
    </tbody>
  );
}

const listOf = (x: string[]) => (x.length < 3 ? x.join(" and ") : `${x.slice(0, -1).join(", ")} and ${x[x.length - 1]}`);
