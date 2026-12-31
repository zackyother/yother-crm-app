import Link from "next/link";
import type { supabaseServer } from "@/lib/supabase-server";
import { getMlsSettings, homesLoaded, shownAddress } from "@/lib/mls";
import { homeOnOffer, sameHome, sortOffers, sortTours } from "@/lib/buying";
import { OFFER_STATE, OFFERS, TERM_TIPS, TOURS } from "@/lib/buying-wording";
import { say, telOf, who, type Who } from "@/lib/snap-wording";
import { ListingCredit, ListingPhoto, StatusBadge } from "@/components/idx";
import { DateTile, daysUntil, Icon, ICON, inWords, isAhead, splitAddress, tileParts } from "./card-bits";
import { InfoTip } from "./info-tip";
import { AddToCalendar } from "./add-to-calendar";
import { calTour, tourSheets } from "@/lib/calendar";
import { CAL, calWho, fill } from "@/lib/calendar-wording";
import { PORTAL_LINK } from "@/lib/text-context";
import "./buying.css";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
export type Tour = {
  id: string; address: string | null; mls_number: string | null; tour_at: string | null; note: string | null;
  listings: { listing_key: string; list_price: number | null; primary_photo_url: string | null; bedrooms_total: number | null; bathrooms_total_integer: number | null; standard_status: string | null; unparsed_address: string | null; city: string | null; internet_address_display_yn: boolean; list_office_name: string | null; source: string | null } | null;
};
type MyOffer = { id: string; label: string | null; status: string; price: number | null; financing: string | null; concessions: number | null; earnest_money: number | null; inspection_days: number | null; inspection_working_days: boolean | null; close_on: string | null; accepted_on: string | null };

export const TOUR_FIELDS = "id,address,mls_number,tour_at,note,listings(listing_key,list_price,primary_photo_url,bedrooms_total,bathrooms_total_integer,standard_status,unparsed_address,city,internet_address_display_yn,list_office_name,source)";

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const text = (w: Who, body: string, home = "") => `sms:${telOf(w)}?&body=${encodeURIComponent(say(body, w, { home }))}`;
const when = (at: string) => { const t = tileParts(at); return [t.weekday, `${t.month} ${t.day}`, t.time].filter(Boolean).join(", "); };
const nameOf = (t: Tour) => (t.listings ? shownAddress(t.listings) : t.address) || (t.mls_number ? `MLS number ${t.mls_number}` : "A home on your list");
// The same, short, for the history. "Address withheld" would say nothing there.
export const tourName = (t: Tour) => inText(t);
// How the home reads inside a text to the agent, where "Address withheld" would tell them nothing.
const inText = (t: Tour) => (t.listings && !t.listings.internet_address_display_yn ? t.listings.city ? `the home in ${t.listings.city}` : "the home" : splitAddress(nameOf(t))[0]);

// A buyer's Tours (prototype "btours"): every home the agent lined up on this purchase, the soonest
// first. "Scheduled" means the agent typed a time in; nothing here claims the seller's side confirmed.
export async function Tours({ sb, tours, deal }: { sb: SB; tours: Promise<Tour[]>; deal: string }) {
  const [rows, settings, homes] = await Promise.all([tours, getMlsSettings(sb), homesLoaded(sb)]);
  const w = who(settings);
  if (!rows.length) {
    return (
      <section className="p-card c-empty-sm">
        <span className="c-empty-ic"><Icon d={ICON.key} size={22} /></span>
        <h2>{TOURS.empty}</h2>
        <p className="p-sub">{say(homes ? TOURS.emptySub : TOURS.emptySubNoHomes, w)}</p>
        {homes ? <Link className="p-btn by-wide" href="/homes">Browse homes</Link> : <a className="p-btn by-wide" href={text(w, TOURS.emptyBody)}>Text {w.agent}</a>}
      </section>
    );
  }
  const { next, open, past } = sortTours(rows, isAhead);
  const cw = calWho(settings, `${PORTAL_LINK}/deal?deal=${deal}`), cal = tourSheets(rows.map(calTour), deal, cw);
  return (<>
    {next.length > 0 && (
      <section className="p-card" aria-labelledby="by-next">
        <div className="p-row"><h2 id="by-next">{TOURS.next}</h2><span className="p-sub">{next.length === 1 ? "1 tour" : `${next.length} tours`}</span></div>
        <ul className="by-list">
          {next.map((t, i) => (
            <li key={t.id}>
              <div className="c-next">
                <DateTile value={t.tour_at!} strong={i === 0} />
                <div className="c-next-text"><b>{when(t.tour_at!)}</b><span className="p-sub">{inWords(daysUntil(t.tour_at!))}</span></div>
                <span className="by-tag is-ok">{TOURS.set}</span>
              </div>
              <TourHome t={t} w={w} />
              <p className="by-line">{say(TOURS.meet, w)} <a href={text(w, TOURS.changeBody, inText(t))}>{TOURS.change}</a></p>
              {cal.one.has(t.id) && <AddToCalendar sheet={cal.one.get(t.id)!} label={CAL.add} name={fill(CAL.addName, cw, { what: cal.one.get(t.id)!.what })} />}
            </li>
          ))}
        </ul>
        {cal.days.map((d) => <AddToCalendar key={d.label} sheet={d.sheet} label={d.label} big />)}
      </section>
    )}
    {open.length > 0 && (
      <section className="p-card" aria-labelledby="by-open">
        <div className="p-row"><h2 id="by-open">{TOURS.open}</h2><span className="p-sub">{open.length === 1 ? "1 home" : `${open.length} homes`}</span></div>
        <ul className="by-list">{open.map((t) => <li key={t.id}><TourHome t={t} w={w} tag={TOURS.waiting} /></li>)}</ul>
      </section>
    )}
    {past.length > 0 && (
      <section className="p-card" aria-labelledby="by-past">
        <h2 id="by-past">{TOURS.past}</h2>
        <ul className="by-list">{past.map((t) => <li key={t.id}><TourHome t={t} w={w} time={when(t.tour_at!)} /></li>)}</ul>
        <a className="p-btn2 by-wide" href={text(w, TOURS.pastBody)}>{say(TOURS.pastAsk, w)}</a>
      </section>
    )}
  </>);
}

function TourHome({ t, w, tag, time }: { t: Tour; w: Who; tag?: string; time?: string }) {
  const l = t.listings, name = nameOf(t);
  const facts = [l?.list_price && money(Number(l.list_price)), l?.bedrooms_total && `${l.bedrooms_total} bd`, l?.bathrooms_total_integer && `${l.bathrooms_total_integer} ba`].filter(Boolean).join(" · ");
  const body = (<>
    <ListingPhoto url={l?.primary_photo_url ?? null} alt={name} className="by-photo" />
    <span className="by-text">
      <b>{name}</b>
      {facts && <span className="p-sub">{facts}</span>}
      {time && <span className="p-sub">{time}</span>}
      {l?.standard_status && l.standard_status !== "Active" && <span><StatusBadge status={l.standard_status} /></span>}
      {tag && <span className="by-tag">{tag}</span>}
    </span>
    {l && <Icon d={ICON.chevron} />}
  </>);
  return (<>
    {l ? <Link className="by-home" href={`/homes/${encodeURIComponent(l.listing_key)}`}>{body}</Link> : <div className="by-home">{body}</div>}
    {l && <ListingCredit office={l.list_office_name} sample={l.source === "sample"} />}
    {t.note?.trim() && <p className="by-note"><span className="c-kicker">{say(TOURS.from, w)}</span>{t.note.trim()}</p>}
  </>);
}

// A buyer's offers (prototype "bodash"): where each one stands and what it says. Only terms that are
// in are shown, and a counter's numbers come from the agent in person, since they aren't kept here.
export async function MyOffers({ sb, offers, tours, dealAddress, homeHref }: { sb: SB; offers: Promise<MyOffer[]>; tours: Promise<Tour[]>; dealAddress: string | null; homeHref: string }) {
  const [rows, list, settings, homes] = await Promise.all([offers, tours, getMlsSettings(sb), homesLoaded(sb)]);
  const w = who(settings), { live, past } = sortOffers(rows);
  const card = (o: MyOffer) => <OfferCard key={o.id} o={o} w={w} home={homeOnOffer(o.label, dealAddress)} list={list} homeHref={homeHref} />;
  return (<>
    <section className="p-note"><Icon d={ICON.shield} /><span>{say(OFFERS.shield, w)}</span></section>
    {!live.length && (
      <section className="p-card c-empty-sm">
        <span className="c-empty-ic"><Icon d={ICON.file} size={22} /></span>
        <h2>{OFFERS.empty}</h2>
        <p className="p-sub">{say(OFFERS.emptySub, w)}</p>
        {homes ? <Link className="p-btn by-wide" href="/homes">Browse homes</Link> : <a className="p-btn by-wide" href={text(w, OFFERS.startBody)}>Text {w.agent}</a>}
      </section>
    )}
    {live.map(card)}
    {past.length > 0 && (<><h2 className="by-h">{OFFERS.past}</h2>{past.map(card)}</>)}
    <Link href="/answers?topic=offers" className="p-card c-offer-more">
      <span className="c-empty-ic"><Icon d={ICON.book} size={22} /></span>
      <span><b>How offers work</b><span className="p-sub">Counteroffers, multiple offers and every term, in plain words</span></span>
      <span aria-hidden="true" className="ak-card-go">›</span>
    </Link>
  </>);
}

function OfferCard({ o, w, home, list, homeHref }: { o: MyOffer; w: Who; home: string | null; list: Tour[]; homeHref: string }) {
  const state = OFFER_STATE[o.status] ?? OFFER_STATE.open, l = sameHome(home, list, (t) => [t.address, t.listings?.internet_address_display_yn ? shownAddress(t.listings) : null])?.listings ?? null;
  const [street, town] = home ? splitAddress(home) : [OFFERS.noHome, ""];
  const terms = [
    o.earnest_money != null && { tip: TERM_TIPS.earnest, value: money(Number(o.earnest_money)) },
    o.concessions ? { tip: TERM_TIPS.costs, value: `Up to ${money(Number(o.concessions))}` } : null,
    o.inspection_days ? { tip: TERM_TIPS.inspection, value: `${o.inspection_days} ${o.inspection_working_days ? "working days" : "days"}` } : null,
    o.close_on ? { tip: TERM_TIPS.closing, value: day(o.close_on) } : null,
  ].filter((x) => !!x);
  const body = (<>
    <ListingPhoto url={l?.primary_photo_url ?? null} alt={street} className="by-photo" />
    <span className="by-text"><b>{street}</b>{town && <span className="p-sub">{town}</span>}<span className={`by-tag is-${state.tone}`}>{state.word}</span></span>
    {l && <Icon d={ICON.chevron} />}
  </>);
  return (
    <section className={`p-card c-offer${o.status === "declined" ? " by-off" : ""}`} aria-label={home ? `Your offer on ${street}` : OFFERS.yours}>
      {l ? <Link className="by-home" href={`/homes/${encodeURIComponent(l.listing_key)}`}>{body}</Link> : <div className="by-home">{body}</div>}
      {l && <ListingCredit office={l.list_office_name} sample={l.source === "sample"} />}
      <div className="by-price">
        <span><span className="p-sub">{OFFERS.yours}</span><b>{o.price == null ? "Not in yet" : money(Number(o.price))}</b></span>
        {o.financing && <span className="c-chip c-chip-soft">{o.financing}</span>}
      </div>
      {o.status === "countered" && <div className="by-call"><b>{OFFERS.counter}</b><span>{say(OFFERS.counterSub, w)}</span></div>}
      {o.status === "approved" && <div className="by-call is-ok"><b>{OFFERS.took}{o.accepted_on ? ` on ${day(o.accepted_on)}` : ""}</b><span>{OFFERS.tookSub}</span></div>}
      {o.status !== "declined" && terms.length > 0 && (
        <div className="c-terms">
          {terms.map(({ tip, value }) => <div key={tip.id}><span className="c-tl">{tip.label}<InfoTip label={tip.label} title={tip.label} lines={tip.lines} answerId={tip.id} /></span><b>{value}</b></div>)}
        </div>
      )}
      {state.steps.length > 0 && (
        <ol className="by-steps">
          {state.steps.map((s) => <li key={s.text} className={s.done ? "is-done" : ""}><span className="lp-dot">{s.done && <Icon d={ICON.check} size={12} />}</span>{s.text}</li>)}
        </ol>
      )}
      {o.status === "approved" ? <Link className="p-btn by-wide" href={homeHref}>See your next steps</Link>
        : o.status !== "declined" && <a className={`${o.status === "countered" ? "p-btn" : "p-btn2"} by-wide`} href={text(w, home ? OFFERS.talkBody : OFFERS.talkBodyPlain, street)}>{say(OFFERS.talk, w)}</a>}
    </section>
  );
}
