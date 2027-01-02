import Link from "next/link";
import type { supabaseServer } from "@/lib/supabase-server";
import { countHomes, countNewSince, criteriaFromSaved, criteriaToQuery, homesLoaded } from "@/lib/mls";
import { AnswerTip } from "./answer-tip";
import { Icon, ICON, tileParts, ZACK_SMS } from "./card-bits";
import type { FormState } from "./form-card";
import { COPY, listingApproved, listingReady, type ListingCopy } from "@/lib/listing-copy";
import { PRICE, priceIsSet, type PriceReport } from "@/lib/price-report";
import { say, type Who } from "@/lib/snap-wording";
import { sortOffers } from "@/lib/buying";
import { OFFER_STATE } from "@/lib/buying-wording";
import { COMPARE } from "@/lib/compare";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
const ask = (text: string) => `${ZACK_SMS}?&body=${encodeURIComponent(text)}`;
const when = (iso: string) => { const t = tileParts(iso); return [t.weekday, `${t.month} ${t.day}`, t.time].filter(Boolean).join(", "); };

// Buyer's search at a glance (prototype "bhome": Homes for you, Saved homes, Showings, Offers).
// Shown on a purchase while still getting pre-approved or touring. Every number is the client's
// own: their saved searches, their hearts, the homes Zack lined up on this deal, offers on this deal.
// While there are no homes in the search (live site before the MLS feed), the two search tiles
// would always read 0, so the card waits unless Zack has added showings or offers.
export async function BuyerGlance({ sb, contactId, tours: seeing, offers: made, keep }: { sb: SB; contactId: string | null; tours: Promise<{ tour_at: string | null }[]>; offers: Promise<{ status: string }[]>; keep: (q: string) => string }) {
  const [inventory, { data: searches }, { count: likes }, toSee, offers] = await Promise.all([
    homesLoaded(sb),
    contactId ? sb.from("saved_searches").select("id,criteria,last_seen_at").eq("contact_id", contactId).order("created_at", { ascending: false }) : Promise.resolve({ data: [] as { id: string; criteria: unknown; last_seen_at: string | null }[] }),
    contactId ? sb.from("listing_reactions").select("listing_key", { count: "exact", head: true }).eq("contact_id", contactId).eq("reaction", "like") : Promise.resolve({ count: 0 }),
    seeing, made,
  ]);
  const hasHomes = inventory > 0;
  const now = Date.now();
  const tours = toSee.flatMap((t) => (t.tour_at && Date.parse(t.tour_at) >= now ? [t.tour_at] : [])).sort((a, b) => Date.parse(a) - Date.parse(b));
  const live = offers.filter((o) => o.status !== "declined");
  if (!hasHomes && !tours.length && !live.length) return null;

  // Homes for you: matches for the newest saved search, plus anything new across all of them.
  let match: { total: number; href: string } | null = null;
  let fresh = 0;
  if (hasHomes && searches?.length) {
    const crits = searches.map((s) => ({ s, c: criteriaFromSaved(s.criteria) }));
    const [total, news] = await Promise.all([
      countHomes(sb, crits[0].c),
      Promise.all(crits.map(({ s, c }) => (s.last_seen_at ? countNewSince(sb, c, s.last_seen_at) : Promise.resolve(0)))),
    ]);
    match = { total, href: `/homes?${criteriaToQuery(crits[0].c).toString()}` };
    fresh = news.reduce((a, b) => a + b, 0);
  }

  const tiles = [
    ...(hasHomes ? [
      {
        label: "Homes for you", value: match ? match.total : 0, href: match?.href ?? "/homes",
        sub: match ? (fresh ? `${fresh} new since you looked` : "From your saved search") : "Save a search to see matches",
        tone: match && fresh ? "ok" : match ? "" : "go",
      },
      { label: "Saved homes", value: likes ?? 0, href: "/homes?picks=like", sub: likes ? "Homes you hearted" : "Tap the heart on any home", tone: "" },
    ] : []),
    {
      label: "Showings", value: tours.length,
      href: toSee.length ? keep("/deal?tab=tours") : ask("Hi Zack, I'd like to see a home: "),
      sub: tours.length ? `Next: ${when(tours[0])}` : toSee.length ? `${toSee.length} on your list` : "None scheduled yet", tone: "",
    },
    {
      label: "Offers", value: live.length,
      href: live.length ? keep("/deal?tab=offers") : ask("Hi Zack, I have a question about making an offer: "),
      sub: live.length ? OFFER_STATE[sortOffers(live).live[0].status]?.word ?? "With Zack" : "Ask Zack anytime", tone: live.length ? "" : "go",
    },
  ];

  return (
    <section className="p-card bg-card" aria-labelledby="bg-h">
      <div className="p-row"><h2 id="bg-h">Your home search</h2>{hasHomes && <Link className="c-more" href="/homes">Browse homes</Link>}</div>
      <div className="bg-grid">
        {tiles.map((t) => {
          const inner = (<>
            <span className="bg-label">{t.label}</span>
            <b className="bg-num">{t.value}</b>
            <span className={`bg-sub${t.tone ? ` is-${t.tone}` : ""}`}>{t.sub}</span>
          </>);
          return t.href.startsWith("/") ? <Link key={t.label} href={t.href} className="bg-tile">{inner}</Link> : <a key={t.label} href={t.href} className="bg-tile">{inner}</a>;
        })}
      </div>
      {hasHomes && (likes ?? 0) > 1 && <Link href="/homes/compare" className="p-btn2 bg-compare">{COMPARE.open.replace("{n}", String(likes))}</Link>}
      {hasHomes && (
        <Link href="/homes/snap" className="bg-snap">
          <Icon d="M4 8a2 2 0 0 1 2-2h2l1.5-2.5h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" size={22} />
          <span><b>In front of a home for sale?</b><span className="p-sub">Take a picture to see its price and details</span></span>
          <Icon d={ICON.chevron} size={18} />
        </Link>
      )}
    </section>
  );
}

// Seller's launch plan (prototype "home" before the listing is live): the steps between signing
// and going live on ValleyMLS. A step is ticked only when Zack's own checklist on this deal shows
// it done (or, for the agreement, when the signed listing agreement is in the client's documents,
// for "tell Zack about your home", when they sent the questionnaire, for the price, when they picked
// one from their report and it's the price on the deal, and for the two approvals,
// when they approved it on their page),
// so nothing is ticked on a guess. "Goes live after you approve it": clients approve everything.
export const TOLD_ZACK = /questionnaire|about (your|the) home|property info|seller('s)? disclosure/i;
export const PLAN_MATCH = { told: TOLD_ZACK, price: /\bpric(e|ing)\b/i, photos: /photo/i };
const PLAN: { label: string; match: RegExp; tip?: string }[] = [
  { label: "Listing agreement signed", match: /listing agreement|right to sell|agreement signed/i },
  { label: "You tell Zack about your home", match: TOLD_ZACK },
  { label: "You and Zack set the price", match: PLAN_MATCH.price },
  { label: "Photo shoot", match: PLAN_MATCH.photos, tip: "photo-day" },
  { label: "You approve the description", match: /description/i },
  { label: "You approve the listing", match: /approve.*listing|listing.*approv|final review/i },
];

export function LaunchPlan({ steps, docs, form, formHref, copy = null, report = null, price = null, copyHref, agent }: { steps: { label: string; due_at: string | null; done: boolean }[]; docs: { label: string | null }[]; form: FormState | null; formHref: string; copy?: ListingCopy | null; report?: PriceReport | null; price?: number | null; copyHref: (path: string) => string; agent?: string }) {
  const rows = PLAN.map((p, i) => {
    const step = steps.find((s) => p.match.test(s.label));
    const doc = i === 0 && docs.some((d) => p.match.test(d.label ?? ""));
    // Sending the property questionnaire is what "tell Zack about your home" means.
    const sent = i === 1 && !!form?.sentAt;
    // Approved on their own page. While that record is here it decides these two, so a change or a new price unticks them.
    const okay = i === 2 ? priceIsSet(report, price) : i === 4 ? !!copy?.approved : i === 5 ? copy && listingApproved(copy, price) : false;
    const waiting = (i === 4 && !!copy?.agent && !copy.approved) || (i === 5 && !!copy?.ask && !okay);
    return { label: p.label, tip: p.tip, done: !waiting && (!!step?.done || doc || sent || !!okay), due: !step?.done && step?.due_at ? step.due_at : null };
  });
  rows.push({ label: "Zack puts it live on ValleyMLS", tip: undefined, done: false, due: null });
  const next = rows.findIndex((r) => !r.done);
  const href = (i: number) => (i === 1 && form && !rows[1].done ? formHref : i === 2 && report?.report ? copyHref("/deal/price") : i === 4 && copy ? copyHref("/deal/description") : i === 5 && copy?.approved ? copyHref("/deal/approve") : null);

  return (<>
    <section className="p-card lp-card" aria-labelledby="lp-h">
      <div className="p-row"><h2 id="lp-h">Zack&rsquo;s launch plan</h2><span className="p-sub">{rows.filter((r) => r.done).length} of {rows.length} done</span></div>
      <ol className="lp-list">
        {rows.map((r, i) => (
          <li key={r.label} className={r.done ? "is-done" : i === next ? "is-next" : ""}>
            <span className="lp-dot">{r.done && <Icon d={ICON.check} size={12} />}</span>
            <span className="lp-text">
              <span>{href(i) ? <Link href={href(i)!}>{r.label}</Link> : r.label}{i === next && <span className="c-now">Up next</span>}</span>
              {r.due && <span className="p-sub">{when(r.due)}</span>}
            </span>
            {r.tip && !r.done && <AnswerTip id={r.tip} agent={agent} />}
          </li>
        ))}
      </ol>
    </section>
    <p className="p-note lp-note"><Icon d={ICON.clock} size={16} /> <span>Your showings, online views and offers show up here once Zack puts your listing on ValleyMLS. Nothing goes live until you approve it.</span></p>
  </>);
}

// One thing at a time: the first thing waiting on them gets the card with the button, and anything else
// waiting is a plain row under it.
export function NextRow({ icon, title, sub, href }: { icon: string; title: string; sub: string; href: string }) {
  return (
    <Link href={href} className="p-card ak-card fc-card is-also">
      <span className="c-journey-ic"><Icon d={icon} /></span>
      <span><b>{title}</b><span className="p-sub">{sub}</span></span>
      <span aria-hidden="true" className="ak-card-go">›</span>
    </Link>
  );
}
const BARS = "M4 20V10M10 20V4M16 20v-7M22 20H2";

// "Your next step" when a price report is in and they haven't picked a price. It goes away once they
// pick, once they ask for an updated report (then the agent is up), or when the agent ticks the
// pricing step on the checklist because they settled it in person. The launch plan still links to it.
export const priceWaits = (report: PriceReport | null, settled: boolean) => !!report?.report && !report.pick && !report.ask && !settled;
export function PriceCard({ who, href, quiet = false }: { who: Who; href: string; quiet?: boolean }) {
  if (quiet) return <NextRow icon={BARS} title={PRICE.card} sub={say(PRICE.cardSub, who)} href={href} />;
  return (
    <section className="p-card fc-card" aria-labelledby="pc-h">
      <div className="fc-top">
        <span className="c-journey-ic"><Icon d={BARS} /></span>
        <div><span className="c-kicker">Your next step</span><h2 id="pc-h">{PRICE.card}</h2><span className="p-sub">{say(PRICE.cardSub, who)}</span></div>
      </div>
      <Link className="p-btn fc-go" href={href}>{PRICE.cardGo}</Link>
    </section>
  );
}

// "Your next step" while getting ready: a description to approve, then the whole listing. Shown only
// when the agent has sent something and is waiting on them.
export const copyWaits = (copy: ListingCopy | null, price: number | null) =>
  !copy ? null : listingReady(copy, price) && !listingApproved(copy, price) ? "listing" as const : copy.agent && !copy.approved ? "words" as const : null;
export function CopyCard({ waits, who, href, quiet = false }: { waits: "listing" | "words"; who: Who; href: (path: string) => string; quiet?: boolean }) {
  const go = waits === "listing";
  if (quiet) return <NextRow icon={go ? ICON.home : ICON.file} title={say(go ? COPY.cardGo : COPY.cardDesc, who)} sub={say(go ? COPY.cardGoSub : COPY.cardDescSub, who)} href={href(go ? "/deal/approve" : "/deal/description")} />;
  return (
    <section className="p-card fc-card" aria-labelledby="cc-h">
      <div className="fc-top">
        <span className="c-journey-ic"><Icon d={go ? ICON.home : ICON.file} /></span>
        <div><span className="c-kicker">Your next step</span><h2 id="cc-h">{say(go ? COPY.cardGo : COPY.cardDesc, who)}</h2><span className="p-sub">{say(go ? COPY.cardGoSub : COPY.cardDescSub, who)}</span></div>
      </div>
      <Link className="p-btn fc-go" href={href(go ? "/deal/approve" : "/deal/description")}>{go ? "Look it over" : "Read it"}</Link>
    </section>
  );
}
