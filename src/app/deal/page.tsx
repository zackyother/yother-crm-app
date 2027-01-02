import Link from "next/link";
import { redirect } from "next/navigation";
import { must, need, signedIn, signInCookie, supabaseServer } from "@/lib/supabase-server";
import { showCentral } from "@/lib/time";
import { localNews, NEWS_SOURCE } from "@/lib/news";
import { PortalTabs } from "@/components/portal-tabs";
import { ListingPhoto, StatusBadge } from "@/components/idx";
import { stageHelp, stageNames, stageNeed } from "@/lib/stages";
import { Documents } from "./documents";
import { HomeScreenTip } from "@/components/home-screen-tip";
import { TrackView } from "@/components/track";
import { Assistant, AssistantTop } from "@/components/assistant";
import { assistantInfo } from "@/lib/assistant/info";
import { canWork, loadSettings } from "@/lib/assistant/settings";
import { ListingReach, reachRows } from "./reach";
import { SellerGlance } from "./seller-glance";
import { summarizeReach } from "@/lib/reach";
import { contactCardOn } from "@/lib/staging";
import { dom, NearYou, ownListing } from "./near-you";
import { Showings, ShowingsCard } from "./showings";
import { sellerShowings, showingsInBar, type SellerShowings } from "@/lib/showings";
import { MyOffers, TOUR_FIELDS, Tours, type Tour } from "./buying";
import { OFFERS, TOURS } from "@/lib/buying-wording";
import { BuyerGlance, CopyCard, copyWaits, LaunchPlan, PLAN_MATCH, PriceCard, priceWaits, TOLD_ZACK } from "./stage-cards";
import { listingCopy } from "./listing-copy-data";
import { priceReport } from "./price-report-data";
import { toursInBar } from "@/lib/buying";
import { getMlsSettings, homesLoaded, shownAddress } from "@/lib/mls";
import { say, who } from "@/lib/snap-wording";
import { AddToCalendar } from "./add-to-calendar";
import { calTour, dateSheets, tourSheets } from "@/lib/calendar";
import { CAL, calWho, fill } from "@/lib/calendar-wording";
import { closingDate, keyDates } from "@/lib/key-dates";
import { PORTAL_LINK } from "@/lib/text-context";
import { FormCard, formState } from "./form-card";
import { clientVendors, Vendors } from "./vendors";
import { InfoTip } from "./info-tip";
import { AnswerTip } from "./answer-tip";
import { dealUpdates, EarlierUpdates, WireWarning } from "./updates";
import { Happened, HappenedCard, happenedSub } from "./happened";
import { HAPPENED } from "@/lib/happened";
import { Sold, SoldCard } from "./sold";
import { Loan, LoanCard } from "./loan";
import { LOAN, loanCard, loanOpen } from "@/lib/loan";
import { SOLD, wrapOpen } from "@/lib/sold";
import { stepAnswer } from "@/lib/checklist";
import { findAnswer } from "@/lib/answers";
import { MarketSnapshot, MarketTip, OwnerSections, WhatsNext } from "./home-hub";
import { NO_DEAL_LINES, NoDealHome } from "./no-deal";
import { pageKindOf, type Intent, type PageKind } from "@/lib/page-kind";
import {
  Avatar, DateTile, dashboardName, daysUntil, greeting, HomeArt, LandArt, Icon, ICON, inWords, isAhead, isSearchPlaceholder, splitAddress, tileParts, ZACK_SMS, ZACK_TEL,
} from "./card-bits";

const fmt = (n?: number | null) => (n == null ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));
const short = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`);
const day = (d?: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "—");
const ID = /^[0-9a-f-]{36}$/i;
const ask = (text: string) => `${ZACK_SMS}?&body=${encodeURIComponent(text)}`;

type Search = { tab?: string; offer?: string; deal?: string; theme?: string; as?: string; assistant?: string; show?: string };
type SB = Awaited<ReturnType<typeof supabaseServer>>;
type Deal = {
  id: string; kind: string; status: string; address: string | null; price: number | null; stage: number; stage_names: string[];
  next_deadline_at: string | null; next_deadline_label: string | null; latest_update: string | null; latest_update_at: string | null;
  market_area: string | null; listing_key: string | null; photo_url: string | null; closing_on: string | null; is_land?: boolean | null; mls_number: string | null;
};

type Step = { id: string; label: string; due_at: string | null; done: boolean; done_at: string | null };
type Doc = { id: string; label: string; category: string; uploaded_at: string };
type Offer = {
  id: string; label: string | null; status: string; price: number | null; financing: string | null; concessions: number | null; est_costs: number | null; net_to_seller: number | null;
  earnest_money: number | null; inspection_days: number | null; close_on: string | null; accepted_on: string | null; closing_agent: string | null;
  earnest_held_by: string | null; inspection_working_days: boolean | null; contingencies: string[] | null;
};

// What a client sees after opening the link in a text: their own deal(s) only (enforced by the
// database). The Home tab opens on one big deal card (photo, where we are, what's next, a way to
// reach Zack), then smaller cards. Everything is a card; nothing reads like a form.
export default async function DealPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { tab = "home", offer: pickedOffer, deal: pickedDeal, theme, as: asParam, assistant, show } = await searchParams;
  const asId = asParam && ID.test(asParam) ? asParam : null;
  // Zack opening "View as client" while signed out lands back on that client after signing in.
  const signInUrl = asId ? `/login?next=${encodeURIComponent(`/deal?as=${asId}${pickedDeal && ID.test(pickedDeal) ? `&deal=${pickedDeal}` : ""}`)}` : "/login?next=/deal";
  if (!(await signInCookie())) redirect(signInUrl);
  const sb = await supabaseServer();
  const themeAttr = theme === "dark" || theme === "light" ? theme : undefined;

  const dealsQuery = () => sb.from("deals")
    .select("id,kind,status,address,price,stage,stage_names,next_deadline_at,next_deadline_label,latest_update,latest_update_at,market_area,listing_key,photo_url,closing_on,is_land,mls_number")
    .in("status", ["active", "closed"])
    .order("status", { ascending: true })            // "active" sorts before "closed"
    .order("closing_on", { ascending: false, nullsFirst: false });

  // Everything that doesn't depend on which deal it is, asked for at once.
  const [{ user, me }, ownDeals, { data: ownName }, asked] = await Promise.all([
    signedIn(), asId ? null : dealsQuery(), sb.rpc("my_first_name"), asId ? clientToView(sb, asId) : null,
    loadSettings(sb), canWork() ? homesLoaded(sb) : null,
  ]);
  if (!user) redirect(signInUrl);

  // "View as client" (Zack, Dec 22): Zack's own sign-in opens one client's page exactly as they'd
  // see it, read only. Only an agent can use it; for anyone else the parameter is ignored. The
  // database lets the agent read every deal, so here the page narrows to that client's deals and
  // to the files shared with them, the same rows their own sign-in would get.
  const viewAs = me?.role === "agent" ? asked : null;
  const deals = must(ownDeals ?? await (viewAs ? dealsQuery().in("id", viewAs.dealIds.length ? viewAs.dealIds : ["00000000-0000-0000-0000-000000000000"]) : dealsQuery())) as Deal[];
  const firstName = viewAs ? viewAs.first : (ownName as string | null);
  // An active deal comes first. Once everything has closed, the hub stays open on the latest closed
  // deal, so clients can still reach their documents. Someone buying and selling at once can switch.
  const deal = deals.find((d) => d.id === pickedDeal) ?? deals[0];
  const closed = deal?.status === "closed";
  const selling = deal?.kind === "sell";
  const asQ = viewAs ? `as=${viewAs.id}` : "";
  const withAs = (q: string) => (asQ && q.startsWith("/deal") ? `${q}${q.includes("?") ? "&" : "?"}${asQ}` : q);
  const keep = (q: string) => withAs(deal && deal.id !== deals[0]?.id ? `${q}${q.includes("?") ? "&" : "?"}deal=${deal.id}` : q);
  const banner = viewAs ? <ViewAsBanner name={viewAs.name} /> : null;
  // The page assistant. Zack sees it too, always as a new client would, and there it's held to the
  // client or the one deal on his screen (see /api/assistant).
  const isClient = me?.role === "client";
  const forHelper = { user, page: "deal" as const, client: isClient, preview: !isClient, as: viewAs?.id, replay: assistant === "new" };

  if (!deal) {
    // No deal yet (past client not in the system, friends and family, prospects): the same
    // dashboard in its "not started" state, with Home, Homes, Market and Answers tabs.
    const onMarket = tab === "market";
    const kindOf = viewAs ? Promise.resolve(pageKindOf(viewAs.type, viewAs.tags)) : Promise.resolve(sb.rpc("my_page_kind")).then((r) => {
      const row = (r.data as { kind: PageKind; intent: Intent }[] | null)?.[0];
      return row ? { kind: row.kind, intent: row.intent } : { kind: "sphere" as PageKind, intent: null as Intent };
    });
    const [pk, market, helper] = await Promise.all([
      kindOf,
      onMarket ? Market({ sb, area: "Huntsville", selling: kindOf.then((k) => k.intent === "sell" || k.intent === "both") }) : MarketSnapshot({ sb, area: "Huntsville", keep: (q) => q }),
      me ? assistantInfo(sb, { ...forHelper, deal: null }) : null,
    ]);
    return (
      <div className="p-shell" data-theme={themeAttr}>
        {banner}
        {!viewAs && <TrackView action={onMarket ? "market" : "home"} />}
        {onMarket && (
          <header className="p-head">
            <div><span className="c-kicker">{dashboardName(firstName)}</span><h1>Your market</h1><span className="p-sub">Huntsville and around</span></div>
            <Avatar size="sm" />
          </header>
        )}
        <main className={`p-main${onMarket ? "" : " c-main"}`}>
          {onMarket ? market : (<>
            <Hello name={firstName} line={NO_DEAL_LINES[pk.kind]} />
            {helper && <AssistantTop info={helper} />}
            <NoDealHome market={market} kind={pk.kind} intent={pk.intent} readOnly={!!viewAs} />
            <AgentCard />
          </>)}
        </main>
        {helper && onMarket && <Assistant info={helper} />}
        <PortalTabs current={onMarket ? "market" : "home"} hasDeal={false} extraParam={asQ || undefined} />
      </div>
    );
  }

  // What this deal's screen needs, all asked for at once: the rows several parts share (checklist,
  // offers, papers, showings), and the tab being opened.
  const buying = deal.kind === "buy" && !closed;
  const plain = ["market", "docs", "vendors", "activity", ...(wrapOpen(deal) ? ["sold"] : []), ...(loanOpen(deal) ? ["loan"] : []), ...(selling && !closed ? ["offers"] : []), ...(buying ? ["offers", "tours"] : [])].includes(tab) ? tab : null;
  const forAsk = canWork();   // the assistant picks its questions from the same rows
  const rowsIf = <T,>(yes: boolean, q: PromiseLike<{ data: unknown; error: { message: string } | null }>) => (yes ? need(q).then((r) => (r ?? []) as T[]) : Promise.resolve<T[]>([]));
  const steps = rowsIf<Step>(!plain || forAsk, sb.from("deal_steps").select("id,label,due_at,done,done_at").eq("deal_id", deal.id).order("sort"));
  const everyOffer = sb.from("offers")
    .select("id,label,price,financing,concessions,est_costs,net_to_seller,status,earnest_money,inspection_days,close_on,accepted_on,closing_agent,earnest_held_by,inspection_working_days,contingencies")
    .eq("deal_id", deal.id);
  // A buyer's own offers tab keeps the ones that didn't work out. Nowhere else shows a declined offer.
  const myOffers = plain === "offers" && buying;
  const allOffers = rowsIf<Offer>(plain === "offers" || plain === "sold" || (!plain && (!selling || deal.stage === 2)) || forAsk, (myOffers ? everyOffer : everyOffer.neq("status", "declined")).order("price", { ascending: false }));
  const offers = myOffers ? allOffers.then((rows) => rows.filter((o) => o.status !== "declined")) : allOffers;
  // Homes to see belong to a search that's still on, not to a home they own.
  const tours = rowsIf<Tour>(!closed && (buying || !plain), sb.from("deal_homes").select(TOUR_FIELDS).eq("deal_id", deal.id).order("sort"));
  const docs = rowsIf<Doc>(!plain || plain === "sold" || forAsk, sb.from("deal_documents").select("id,label,category,uploaded_at").eq("deal_id", deal.id).eq("visible_to_client", true).eq("status", "ready").order("uploaded_at", { ascending: false }));
  // Showings (Zack, Dec 24). The tab has a place in the bar while the home is on the market; after
  // that a card on Home still leads to it.
  const shown = selling && !closed ? sellerShowings(sb, deal.id) : Promise.resolve(null);
  const home = () => homeRows({ sb, deal, steps, offers, tours, contactId: viewAs ? viewAs.id : me?.contact_id ?? null, keep });
  const [stepRows, offerRows, docRows, showings, tourRows, homeFirst, tabBody] = await Promise.all([
    steps, offers, docs, shown, tours,
    !plain && tab !== "showings" ? home() : null,
    plain === "docs" ? Documents({ sb, first: deal.id, onlyDeals: viewAs ? deals.map((d) => d.id) : undefined })
      : plain === "tours" ? Tours({ sb, tours, deal: deal.id })
      : myOffers ? MyOffers({ sb, offers: allOffers, tours, dealAddress: deal.address, homeHref: keep("/deal") })
      : plain === "market" ? Market({ sb, area: deal.market_area, selling })
      : plain === "activity" ? Happened({ sb, deal, show, keep, showings: closed && selling ? sellerShowings(sb, deal.id) : shown, tours })
      : plain === "sold" ? Sold({ sb, deal, docs, offers, keep })
      : plain === "loan" ? Loan({ sb, deal, keep })
      : plain === "vendors" ? Vendors({ sb, dealId: deal.id, bare: true, focus: closed ? null : stageNeed(deal.kind, stageNames(deal.kind, deal.stage_names)[Math.min(Math.max(deal.stage, 1), deal.stage_names?.length || 6) - 1]) })
      : null,
  ]);
  const showingsTab = showingsInBar(deal, showings);
  const toursTab = toursInBar(deal, tourRows.length);
  const hasShowings = showingsTab || (!!showings && showings.past.length + showings.next.length > 0);
  const current = plain ?? (tab === "showings" && hasShowings ? "showings" : "home");
  const [helper, rows] = await Promise.all([
    me ? assistantInfo(sb, { ...forHelper, deal, showings, onPage: { steps: stepRows, offers: offerRows, papers: docRows.length } }) : null,
    current === "home" ? homeFirst ?? home() : null,
  ]);
  const title = { offers: buying ? OFFERS.title : "Offers", tours: TOURS.title, showings: "Showings", docs: "Your documents", market: "Your market", vendors: "People Zack trusts", activity: HAPPENED.title, sold: closed ? SOLD.title : SOLD.titleSoon, loan: LOAN.title }[current];
  const sub = {
    offers: buying ? OFFERS.sub : "Presented by Zack Yother",
    tours: current === "tours" ? say(TOURS.sub, who(await getMlsSettings(sb))) : "",
    showings: splitAddress(deal.address)[0],
    docs: "Kept here for good, even after closing",
    market: deal.market_area && !/^huntsville$/i.test(deal.market_area.trim()) ? `${deal.market_area} and around Huntsville` : "Huntsville and around",
    vendors: "Local pros for every step",
    activity: happenedSub(selling, closed),
    sold: closed ? SOLD.sub : SOLD.subSoon,
    loan: LOAN.sub,
  }[current];

  return (
    <div className="p-shell" data-theme={themeAttr}>
      {banner}
      {!viewAs && <TrackView action={["tours", "activity", "sold", "loan"].includes(current) ? "home" : current} deal={deal.id} />}
      {current !== "home" && (
        <header className="p-head">
          <div><span className="c-kicker">{dashboardName(firstName)}</span><h1>{title}</h1><span className="p-sub">{sub}</span></div>
          <Avatar size="sm" />
        </header>
      )}
      <main className={`p-main${current === "home" ? " c-main" : ""}`}>
        {rows && <Home {...{ rows, deal, deals, firstName, keep, withAs, showings }} offers={offerRows} steps={stepRows} docs={docRows} viewAs={!!viewAs} top={helper && <AssistantTop key={helper.deal} info={helper} />} />}
        {current === "offers" && !buying && <Offers offers={offerRows} picked={pickedOffer} keep={keep} underContract={deal.stage >= 3} />}
        {current === "showings" && showings && <Showings s={showings} street={splitAddress(deal.address)[0]} />}
        {tabBody}
        {current === "vendors" && !tabBody && <section className="p-card c-empty-sm"><span className="c-empty-ic"><Icon d={ICON.phone} size={22} /></span><h2>Coming soon</h2><p className="p-sub">Zack&rsquo;s go-to lenders, inspectors and movers will show up here.</p></section>}
      </main>
      {helper && current !== "home" && <Assistant info={helper} />}
      <PortalTabs current={(current === "showings" && !showingsTab) || (current === "tours" && !toursTab) || myOffers || current === "activity" || current === "sold" || current === "loan" ? "home" : current} selling={selling && !closed} showings={showingsTab} tours={toursTab} dealParam={deal.id !== deals[0]?.id ? deal.id : undefined} extraParam={asQ || undefined} />
    </div>
  );
}

// The top of the Home tab: the client's RE Dashboard name, then a greeting and where things stand.
function Hello({ name, line, greet = true }: { name: string | null; line: string; greet?: boolean }) {
  return (
    <div className="c-hello">
      <div>
        <h1 className="c-hello-hi">{dashboardName(name)}</h1>
        <span className="p-sub">{greet ? `${greeting()}. ${line}` : line}</span>
      </div>
      <a href={ZACK_SMS} className="c-hello-av" aria-label="Text Zack"><Avatar size="sm" /></a>
    </div>
  );
}

// Where the deal stands, worked out from the deal itself.
function placeOf(deal: Deal) {
  const closed = deal.status === "closed", selling = deal.kind === "sell";
  const stages = stageNames(deal.kind, deal.stage_names);
  const stageIdx = Math.min(Math.max(deal.stage, 1), stages.length) - 1;
  return {
    closed, selling, stages, stageIdx, stage: stages[stageIdx], nextStage: stages[stageIdx + 1],
    // A sale still in its first step isn't on ValleyMLS yet (prototype: "not live yet").
    prepping: selling && !closed && stageIdx === 0 && !deal.listing_key,
    // A purchase with no home picked yet reads "Your next home · Search in progress".
    searching: deal.kind === "buy" && !closed && isSearchPlaceholder(deal.address),
    // From the signed contract to closing, when money moves and scammers write.
    underContract: !closed && stageIdx >= 2,
  };
}

// What only the Home tab needs. One round of questions, asked together.
async function homeRows({ sb, deal, steps, offers, tours, contactId, keep }: { sb: SB; deal: Deal; steps: Promise<Step[]>; offers: Promise<Offer[]>; tours: Promise<Tour[]>; contactId: string | null; keep: (q: string) => string }) {
  const { closed, selling, stage, stageIdx, prepping, searching, underContract } = placeOf(deal);
  const formKind = selling ? "sell" as const : "buy" as const;
  const [tourRows, listing, near, form, copy, priced, settings, glance, reach, vendors, vendorList, market, updates] = await Promise.all([
    tours,
    deal.listing_key ? ownListing(sb, deal.listing_key) : null,
    // Homes near yours (sellers mid-deal). Hidden until there are listings to show; until then the
    // plain "See what's for sale near you" link stays, as it was.
    !closed && selling ? NearYou({ sb, deal }) : null,
    // The client's own form: a seller's questionnaire while getting ready, a buyer's wish list while
    // still searching. Off once a home is picked or listed, and where the table isn't set up yet.
    prepping || (searching && stageIdx < 2) ? formState(sb, deal.id, formKind) : null,
    // The listing description and the final okay, while a sale is getting ready. Null where the database
    // doesn't have them yet, and then nothing new shows.
    prepping ? listingCopy(sb, deal.id) : null,
    prepping ? priceReport(sb, deal.id) : null,
    closed ? null : getMlsSettings(sb),
    !selling && !closed && stageIdx < 2 ? BuyerGlance({ sb, contactId, tours, offers, keep }) : null,
    !closed && selling ? reachRows(sb, deal.id) : null,
    clientVendors(sb, deal.id),
    Vendors({ sb, dealId: deal.id, limit: 4, moreHref: keep("/deal?tab=vendors"), focus: closed ? null : stageNeed(deal.kind, stage) }),
    closed ? MarketSnapshot({ sb, area: deal.market_area, keep }) : null,
    dealUpdates(sb, deal.id),
    steps,
  ]);
  return { tours: tourRows, listing, near, form, formKind, copy, priced, w: settings && who(settings), glance, reach, hasVendors: vendors.length > 0, vendorList, market, updates, cal: settings && calWho(settings, `${PORTAL_LINK}/deal?deal=${deal.id}`) };
}

function Home({ rows, deal, deals, offers, steps, docs, firstName, keep, viewAs, withAs, showings, top }: { rows: Awaited<ReturnType<typeof homeRows>>; deal: Deal; deals: Deal[]; offers: Offer[]; steps: Step[]; docs: Doc[]; firstName: string | null; keep: (q: string) => string; viewAs: boolean; withAs: (q: string) => string; showings: SellerShowings | null; top: React.ReactNode }) {
  const { closed, selling, stages, stageIdx, stage, nextStage, prepping, searching, underContract } = placeOf(deal);
  const { tours, listing, near, form, formKind, copy, priced, w } = rows;
  const docCount = docs.length;
  // On the market: the four numbers sellers ask about, right under the updates.
  const glance = selling && !closed && stageIdx === 1
    ? SellerGlance({ reach: summarizeReach(rows.reach ?? []), showings: showingsInBar(deal, showings) ? showings : null, offers, days: listing?.standard_status === "Active" ? dom(listing) : null, keep }) : null;
  const photo = listing?.primary_photo_url ?? deal.photo_url;
  // Went over it with Zack in person: he ticks his own checklist step and the card goes away.
  const formByZack = steps.some((s) => s.done && TOLD_ZACK.test(s.label));
  // What's waiting on them while the home gets ready. The final okay comes first, then the plan's order.
  const formWaits = !!form && !form.sentAt && !formByZack;
  const pricing = priceWaits(priced, steps.some((s) => s.done && PLAN_MATCH.price.test(s.label)));
  const toDo = copyWaits(copy, deal.price);
  const loan = loanOpen(deal) ? loanCard(stage, steps, form?.pre ?? null) : null;
  const formHref = withAs(`/deal/questionnaire?deal=${deal.id}`);
  const copyHref = (path: string) => withAs(`${path}?deal=${deal.id}`);
  const [street, town] = searching ? ["Your next home", "Search in progress"] : splitAddress(deal.address);

  // Next thing with a date still ahead: Zack's own "next deadline" first, else the soonest open step.
  // A date that has gone by is never shown as what's next.
  const openSteps = steps.filter((s) => !s.done);
  const dated = openSteps.filter((s): s is Step & { due_at: string } => !!s.due_at).sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));
  const soonest = dated.find((s) => isAhead(s.due_at));
  const nextDated = deal.next_deadline_at && isAhead(deal.next_deadline_at)
    ? { label: deal.next_deadline_label ?? "Next deadline", at: deal.next_deadline_at }
    : soonest ? { label: soonest.label, at: soonest.due_at } : null;
  const nextOpen = openSteps.find((s) => !s.due_at || isAhead(s.due_at));
  const closingAt = closingDate(steps, deal.closing_on);
  const dates = keyDates(steps, deal.closing_on, daysUntil);
  // "Add to calendar" (Zack, Dec 31), on each key date and each showing still ahead.
  const forDates = rows.cal && dateSheets(dates.filter((d) => isAhead(d.at)), deal, rows.cal);
  const forTours = rows.cal && tourSheets(tours.map(calTour), deal.id, rows.cal);

  // Only once there's something with a day on it to show.
  const story = !!deal.latest_update_at || !!docCount || rows.updates.some((u) => u.posted_at) || steps.some((s) => s.done_at) || !!showings?.past.length || !!form?.sentAt || (closed && !!deal.closing_on);

  const line = closed
    ? (selling ? "Congratulations on your sale." : deal.is_land ? "Congratulations on your land." : "Welcome home.")
    : closingAt && daysUntil(closingAt) >= 0
      ? `${daysUntil(closingAt) === 0 ? "Closing is today" : `${daysUntil(closingAt)} day${daysUntil(closingAt) === 1 ? "" : "s"} to closing`}. Here's where things stand.`
      : `Here's where your ${selling ? "sale" : "purchase"} stands.`;

  return (<>
    <Hello name={firstName} line={line} greet={!closed} />
    {top}

    {deals.length > 1 && (
      <nav className="c-switch" aria-label="Your homes">
        {deals.map((d) => (
          <Link key={d.id} href={withAs(d.id === deals[0].id ? "/deal" : `/deal?deal=${d.id}`)} className={d.id === deal.id ? "on" : ""} aria-current={d.id === deal.id ? "page" : undefined}>
            <span className="c-kicker">{d.status === "closed" ? "Closed" : d.kind === "sell" ? "Selling" : "Buying"}</span>
            <span>{d.kind === "buy" && d.status !== "closed" && isSearchPlaceholder(d.address) ? "Next home" : splitAddress(d.address)[0]}</span>
          </Link>
        ))}
      </nav>
    )}

    {/* The deal card: the one thing every client sees first. */}
    <section className="c-hero" aria-label="Your deal">
      <div className="c-hero-media">
        {photo ? <ListingPhoto url={photo} alt={deal.address ?? "Your home"} className="c-hero-img" /> : deal.is_land ? <LandArt /> : <HomeArt />}
        <div className="c-hero-top">
          <span className={`c-chip${closed ? " c-chip-home" : prepping ? " c-chip-prep" : ""}`}>{closed ? (selling ? "Sold" : deal.is_land ? "Your land" : "Your home") : prepping ? "Getting ready · not live yet" : selling ? "Selling" : "Buying"}</span>
          {listing?.standard_status && !closed && <StatusBadge status={listing.standard_status} />}
        </div>
        <div className="c-hero-cap">
          <h1 className="c-street">{street}</h1>
          <span className="c-town">{[town, deal.price ? fmt(deal.price) : null].filter(Boolean).join(" · ")}</span>
        </div>
      </div>

      <div className="c-hero-body">
        {closed ? (
          <div className="c-done">
            <span className="c-done-badge"><Icon d={ICON.check} size={20} /></span>
            <div><b>{selling ? "Sold!" : deal.is_land ? "It's yours!" : "Welcome home!"}</b><span className="p-sub">Closed{deal.closing_on ? ` ${new Date(`${deal.closing_on}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" })}` : ""} with Zack Yother. Your papers stay in Documents for good.</span></div>
          </div>
        ) : (<>
          <div className="c-steps" role="img" aria-label={`Step ${stageIdx + 1} of ${stages.length}: ${stage}`}>
            {stages.map((s, i) => <span key={s} className={i < stageIdx ? "is-done" : i === stageIdx ? "is-now" : ""} />)}
          </div>
          <div className="c-stage">
            <div><span className="c-kicker">Step {stageIdx + 1} of {stages.length}</span><b>{stage}</b></div>
            {nextStage && <span className="c-then">Then: {nextStage}</span>}
          </div>
          {stageHelp(deal.kind, stage) && <p className="c-help">{stageHelp(deal.kind, stage)}</p>}
          {nextDated && (
            <div className={`c-next${daysUntil(nextDated.at) <= 2 ? " is-soon" : ""}`}>
              <DateTile value={nextDated.at} strong />
              <div className="c-next-text">
                <span className="c-kicker">Up next</span>
                <b>{nextDated.label}</b>
                <span className="p-sub">{[tileParts(nextDated.at).weekday, tileParts(nextDated.at).time].filter(Boolean).join(", ")} · {inWords(daysUntil(nextDated.at))}</span>
              </div>
            </div>
          )}
        </>)}
        <div className="c-quick">
          <a href={ZACK_SMS}><Icon d={ICON.chat} /><span>Text Zack</span></a>
          <a href={ZACK_TEL}><Icon d={ICON.phone} /><span>Call</span></a>
          {!selling && !closed && stageIdx < 2 && !docCount
            ? <Link href="/homes"><Icon d={ICON.search} /><span>Browse homes</span></Link>
            : <Link href={keep("/deal?tab=docs")}><Icon d={ICON.folder} /><span>Documents{docCount ? ` · ${docCount}` : ""}</span></Link>}
        </div>
      </div>
    </section>

    {!deal.latest_update && !closed && (
      <section className="p-card c-update c-welcome" aria-label="Welcome from Zack">
        <div className="c-update-head">
          <Avatar size="sm" />
          <div><b>Zack Yother</b><span className="p-sub">Your agent</span></div>
        </div>
        <p className="c-bubble">{`Welcome${firstName ? `, ${firstName}` : ""}! This is your page for ${searching ? "your home search" : street}. I'll post updates, key dates and documents here as we go, so you always know what step we're on. Text me anytime.`}</p>
        <a className="c-reply" href={ask("Hi Zack, ")}>Text Zack</a>
        <EarlierUpdates rows={rows.updates} latest={null} closed={false} />
      </section>
    )}

    <HomeScreenTip />

    {deal.latest_update && (
      <section className="p-card c-update" aria-label="Latest from Zack">
        <div className="c-update-head">
          <Avatar size="sm" />
          <div><b>Zack Yother</b><span className="p-sub">{deal.latest_update_at ? showCentral(deal.latest_update_at) : "Your agent"}</span></div>
        </div>
        <p className="c-bubble">{deal.latest_update}</p>
        <a className="c-reply" href={ask("Re: your update. ")}>Reply</a>
        <EarlierUpdates rows={rows.updates} latest={deal.latest_update} closed={closed} />
      </section>
    )}

    {closed && selling && <SoldCard href={keep("/deal?tab=sold")} closed closedOn={deal.closing_on} land={!!deal.is_land} />}
    {closed && !selling && <OwnerSections dealId={deal.id} closingOn={deal.closing_on} land={!!deal.is_land} keep={keep} hasVendors={rows.hasVendors} />}
    {rows.market}

    {toDo === "listing" && w && <CopyCard waits="listing" who={w} href={copyHref} />}
    {formWaits && form && <FormCard kind={formKind} state={form} href={formHref} quiet={toDo === "listing"} />}
    {loan && w && <LoanCard kind={loan} who={w} href={keep("/deal?tab=loan")} quiet={formWaits} />}
    {pricing && w && <PriceCard who={w} href={copyHref("/deal/price")} quiet={formWaits || toDo === "listing"} />}
    {toDo === "words" && w && <CopyCard waits="words" who={w} href={copyHref} quiet={formWaits || pricing} />}
    {prepping && <LaunchPlan steps={steps} docs={docs} form={form} formHref={formHref} copy={copy} report={priced} price={deal.price} copyHref={copyHref} agent={w?.agent} />}
    {rows.glance}
    {glance}
    {form?.sentAt && <FormCard kind={formKind} state={form} href={formHref} />}

    {!closed && dates.length > 0 && (
      <section className="p-card c-dates" aria-labelledby="dates-h">
        <div className="p-row"><h2 id="dates-h">Key dates</h2>{forDates?.all && <AddToCalendar sheet={forDates.all} label={CAL.addDates} />}</div>
        <div className="c-date-row">
          {dates.map((s) => (
            <div key={s.id} className={`c-date${s.closing ? " is-closing" : ""}`}>
              <DateTile value={s.at} strong={s.closing} />
              <b>{s.label}</b>
              <span className="p-sub">{inWords(daysUntil(s.at))}</span>
              {forDates?.one.has(s.id) && <AddToCalendar sheet={forDates.one.get(s.id)!} label={CAL.addShort} name={fill(CAL.addName, rows.cal!, { what: s.label })} />}
            </div>
          ))}
        </div>
      </section>
    )}

    {underContract && w && <WireWarning selling={selling} who={w} />}

    {showings && <ShowingsCard s={showings} href={keep("/deal?tab=showings")} counted={!!glance} />}
    {rows.reach && <ListingReach rows={rows.reach} />}
    {near}

    {/* Once under contract, "homes yours is up against" no longer applies, so the link waits until after closing. */}
    {(closed || (selling && !near && stageIdx < 2)) && (
      <Link href={`/homes${deal.market_area ? `?area=${encodeURIComponent(deal.market_area)}` : ""}`} className="p-card hs-near">
        <span className="c-empty-ic"><Icon d={ICON.search} size={22} /></span>
        <span><b>{selling && !closed ? "See what's for sale near you" : "Homes for sale near you"}</b>
          <span className="p-sub">{selling && !closed ? "The homes yours is up against, with photos and prices, on a map." : "Keep an eye on your area, or start looking for your next one."}</span></span>
        <span aria-hidden="true" className="hs-near-go">›</span>
      </Link>
    )}

    {!closed && !!steps.length && (
      <section className="p-card c-timeline" aria-labelledby="steps-h">
        <div className="p-row"><h2 id="steps-h">Your checklist</h2><span className="p-sub">{steps.length - openSteps.length} of {steps.length} done</span></div>
        <ol>
          {steps.map((s, i) => {
            const isNext = s === nextOpen;
            const tip = s.done ? null : stepAnswer(deal.kind, s.label, !!deal.is_land);
            return (
              <li key={i} className={s.done ? "is-done" : isNext ? "is-next" : ""}>
                <span className="c-node">{s.done && <Icon d={ICON.check} size={13} />}</span>
                <div>
                  <span className="c-tl-label">{s.label}{isNext && <span className="c-now">Up next</span>}</span>
                  {s.done && s.done_at && <span className="p-sub">Done {new Date(s.done_at).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })}</span>}
                  {!s.done && s.due_at && <span className="p-sub">{[tileParts(s.due_at).weekday, `${tileParts(s.due_at).month} ${tileParts(s.due_at).day}`, tileParts(s.due_at).time].filter(Boolean).join(", ")}</span>}
                </div>
                {tip && <AnswerTip id={tip} agent={w?.agent} />}
              </li>
            );
          })}
        </ol>
      </section>
    )}

    {!closed && (
      <details className="p-card c-journey">
        <summary>
          <span className="c-journey-ic"><Icon d={ICON.book} /></span>
          <span><b>How your {selling ? "sale" : "purchase"} works</b><span className="p-sub">{stages.length} steps, in plain words</span></span>
          <span className="c-chev"><Icon d={ICON.chevron} /></span>
        </summary>
        <ol>
          {stages.map((s, i) => (
            <li key={s} className={i < stageIdx ? "is-done" : i === stageIdx ? "is-now" : ""}>
              <span className="c-num">{i < stageIdx ? <Icon d={ICON.check} size={13} /> : i + 1}</span>
              <div><b>{s}{i === stageIdx && <span className="c-now">You are here</span>}</b>{stageHelp(deal.kind, s) && <span className="p-sub">{stageHelp(deal.kind, s)}</span>}</div>
            </li>
          ))}
        </ol>
      </details>
    )}

    {!closed && wrapOpen(deal) && <SoldCard href={keep("/deal?tab=sold")} closed={false} closedOn={null} land={!!deal.is_land} />}
    {story && <HappenedCard href={keep("/deal?tab=activity")} selling={selling} closed={closed} />}

    <Link href={closed ? "/answers?topic=after" : "/answers"} className="p-card ak-card">
      <span className="c-journey-ic"><Icon d={ICON.chat} /></span>
      <span><b>Ask Zack anything</b><span className="p-sub">{closed ? `${selling || deal.is_land ? "Taxes, papers" : "Homestead, property taxes"} and more, in plain words` : `Plain answers about ${selling ? "offers, closing" : "inspections, closing"} and more`}</span></span>
      <span aria-hidden="true" className="ak-card-go">›</span>
    </Link>

    {!!docCount && (
      <section className="p-card c-docs" aria-labelledby="docs-h">
        <div className="p-row"><h2 id="docs-h">{closed ? `Your ${deal.is_land ? "land" : "home"} file` : "Documents"}</h2><Link className="c-more" href={keep("/deal?tab=docs")}>See all {docCount}</Link></div>
        {docs.slice(0, 3).map((d) => (
          <a key={d.id} className="c-doc" href={`/api/documents/${d.id}`} target="_blank" rel="noopener noreferrer">
            <span className={`c-doc-ic c-cat-${d.category.toLowerCase().replace(/\W+/g, "")}`}><Icon d={ICON.file} /></span>
            <span className="c-doc-text"><b>{d.label}</b><span className="p-sub">{d.category} · added {new Date(d.uploaded_at).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })}</span></span>
            <Icon d={ICON.chevron} />
          </a>
        ))}
      </section>
    )}

    {!!tours.length && (
      <section className="p-card c-tours" aria-labelledby="tours-h">
        <div className="p-row"><h2 id="tours-h">Homes to see</h2>{selling ? <span className="p-sub">{tours.length} on your list</span> : <Link className="c-more" href={keep("/deal?tab=tours")}>{tours.length > 1 ? `See all ${tours.length}` : "See the details"}</Link>}</div>
        <div className="c-tour-row">
          {tours.map((t) => {
            const l = t.listings;
            const inner = (<>
              <ListingPhoto url={l?.primary_photo_url ?? null} alt={t.address ?? "Home"} className="c-tour-img" />
              <span className="c-tour-text">
                <b>{l?.list_price ? fmt(l.list_price) : (l ? shownAddress(l) : t.address ?? (t.mls_number ? `MLS number ${t.mls_number}` : "A home on your list"))}</b>
                <span className="p-sub">{[l && shownAddress(l), l?.bedrooms_total && `${l.bedrooms_total} bd`, l?.bathrooms_total_integer && `${l.bathrooms_total_integer} ba`].filter(Boolean).join(" · ")}</span>
                {t.tour_at && <span className="c-tour-when">Tour {showCentral(t.tour_at)}</span>}
              </span>
            </>);
            const cal = forTours?.one.get(t.id);
            return (
              <div key={t.id} className="c-tour">
                {l ? <Link href={`/homes/${encodeURIComponent(l.listing_key)}`} className="c-tour-in">{inner}</Link> : <div className="c-tour-in">{inner}</div>}
                {cal && <AddToCalendar sheet={cal} label={CAL.add} name={fill(CAL.addName, rows.cal!, { what: cal.what })} />}
              </div>
            );
          })}
        </div>
        {forTours?.days.map((d) => <AddToCalendar key={d.label} sheet={d.sheet} label={d.label} big />)}
      </section>
    )}

    {rows.vendorList}

    {closed && <WhatsNext selling={selling} land={!!deal.is_land} />}

    <AgentCard />
    {!viewAs && <form action="/logout" method="post" className="p-signout"><button className="link">Sign out</button></form>}
  </>);
}

// The client behind "View as client": their first name and their deals. Used only once the signed-in
// person turns out to be an agent; for anyone else the database gives back nothing but their own.
async function clientToView(sb: SB, contactId: string) {
  const [{ data: c }, { data: links }] = await Promise.all([
    sb.from("contacts").select("id,name,type,tags").eq("id", contactId).maybeSingle(),
    sb.from("deal_clients").select("deal_id").eq("contact_id", contactId),
  ]);
  if (!c) return null;
  return { id: c.id as string, name: (c.name as string) || "this client", first: ((c.name as string) || "").replace(/^\s*Sample:\s*/i, "").trim().split(/\s+/)[0] || null, dealIds: (links ?? []).map((l) => l.deal_id as string), type: (c.type as string | null) ?? null, tags: (c.tags as string[] | null) ?? null };
}

function ViewAsBanner({ name }: { name: string }) {
  return (
    <div className="c-viewas" role="note">
      <span><b>Viewing as {name}</b> · read only, nothing is sent</span>
      <Link href="/console/deals">Back to console</Link>
    </div>
  );
}

// What the seller would walk away with, or null while it isn't known. With no selling costs entered
// yet, the saved figure is only the price less concessions: too high to show anyone as their net.
function netOf(o: Offer): number | null {
  if (o.net_to_seller == null) return null;
  const net = Number(o.net_to_seller);
  return o.est_costs == null && o.price != null && net >= Number(o.price) - Number(o.concessions ?? 0) ? null : net;
}

function Offers({ offers, picked, keep, underContract = false }: { offers: Offer[]; picked?: string; keep: (q: string) => string; underContract?: boolean }) {
  // Under contract (Zack, Dec 22): the tab shows the offer they accepted and what still has to
  // happen, not a list to compare. Other offers stay out of the way below it.
  const accepted = offers.find((o) => o.status === "approved");
  if (underContract && accepted) return <UnderContract o={accepted} />;
  if (underContract && !offers.length) {
    return (<>
      <section className="p-card c-empty-sm">
        <span className="c-empty-ic"><Icon d={ICON.check} size={22} /></span>
        <h2>You&rsquo;re under contract</h2>
        <p className="p-sub">Zack will add the terms you agreed to here. Your key dates are on Home.</p>
      </section>
      <AgentCard />
    </>);
  }
  if (!offers.length) {
    return (<>
      <Shield />
      <section className="p-card c-empty-sm">
        <span className="c-empty-ic"><Icon d={ICON.file} size={22} /></span>
        <h2>No offers yet</h2>
        <p className="p-sub">You&rsquo;ll get a text from Zack the moment one comes in, and it&rsquo;ll show up here side by side with any others.</p>
      </section>
      <OffersHelp />
      <AgentCard />
    </>);
  }
  const cur = offers.find((o) => o.id === picked) ?? offers[0];
  const net = netOf(cur);
  const status = (s: string) => (s === "approved" ? "Accepted" : s === "countered" ? "Countered" : null);
  const name = (o: typeof cur, i: number) => o.label || `Offer ${String.fromCharCode(65 + i)}`;
  return (<>
    <Shield />
    {offers.length > 1 && (
      <div className="p-offers" role="tablist" aria-label="Offers">
        {offers.map((o, i) => (
          <Link key={o.id} href={keep(`/deal?tab=offers&offer=${o.id}`)} className={`p-offer${o.id === cur.id ? " on" : ""}`} role="tab" aria-selected={o.id === cur.id}>
            <span className="p-sub">{[name(o, i), status(o.status)].filter(Boolean).join(" · ")}</span>
            <span className="p-offer-price">{o.price ? short(o.price) : "—"}</span>
          </Link>
        ))}
      </div>
    )}
    <section className="p-card c-offer">
      <div className="p-row">
        <span className="c-kicker">{name(cur, offers.indexOf(cur))}{status(cur.status) ? ` · ${status(cur.status)}` : ""}</span>
        {cur.financing && <span className="c-chip c-chip-soft">{cur.financing}</span>}
      </div>
      <div className="c-offer-price">{fmt(cur.price)}</div>
      <div className="c-net">
        <span className="c-tl">You&rsquo;d net about<Tip id="net" label="Your net" title={"What \u201cYou\u2019d net about\u201d means"} /></span>
        <b>{net == null ? "Not in yet" : fmt(net)}</b>
        <span className="p-sub">{net == null ? "Zack is still adding your selling costs. Your net shows here once they’re in." : "before your mortgage payoff"}</span>
      </div>
      <div className="c-terms">
        <div><span className="c-tl">Earnest money<Tip id="earnest-money" label="Earnest money" title="Earnest money" /></span><b>{fmt(cur.earnest_money)}</b></div>
        <div><span className="c-tl">Toward their costs<Tip id="seller-paid-costs" label="Seller-paid costs" title="Toward their costs (seller-paid costs)" /></span><b>{fmt(cur.concessions)}</b></div>
        <div><span className="c-tl">Inspection period<Tip id="inspection-period" label="Inspection period" title="Inspection period" /></span><b>{cur.inspection_days ? `${cur.inspection_days} days` : "—"}</b></div>
        <div><span className="c-tl">Closing date<Tip id="closing-date" label="Closing date" title="Closing date" /></span><b>{day(cur.close_on)}</b></div>
      </div>
    </section>
    <span className="p-fine">Net = price − what you pay toward their costs − your estimated selling costs. Estimates only.</span>
    <div className="p-actions">
      <a className="p-btn2" href={ask(`Question about the ${cur.price ? short(cur.price) : ""} offer: `)}>Ask about it</a>
      <a className="p-btn" href={ZACK_TEL}>Talk strategy</a>
    </div>
    <OffersHelp />
  </>);
}

// The accepted offer as a seller sees it while under contract: the deal they agreed to, then what
// has to happen before closing. Buyers stay "the buyers" (no names) on every client page.
function UnderContract({ o }: { o: Offer }) {
  const net = netOf(o);
  const lead = [
    o.accepted_on ? `You accepted this offer on ${day(o.accepted_on)}.` : "You accepted this offer.",
    o.close_on ? `Closing is set for on or before ${day(o.close_on)}${o.closing_agent ? ` at ${o.closing_agent}` : ""}.` : null,
  ].filter(Boolean).join(" ");
  return (<>
    <section className="p-card c-offer c-uc">
      <div className="p-row">
        <span className="c-kicker">Under contract</span>
        {o.financing && <span className="c-chip c-chip-soft">{o.financing}</span>}
      </div>
      <div className="c-offer-price">{fmt(o.price)}</div>
      <p className="p-sub c-uc-lead">{lead}</p>
      {net != null && (
        <div className="c-net">
          <span className="c-tl">You&rsquo;d net about<Tip id="net" label="Your net" title={"What \u201cYou\u2019d net about\u201d means"} /></span>
          <b>{fmt(net)}</b>
          <span className="p-sub">before your mortgage payoff</span>
        </div>
      )}
      <div className="c-terms">
        <div><span className="c-tl">Earnest money<Tip id="earnest-money" label="Earnest money" title="Earnest money" /></span><b>{fmt(o.earnest_money)}</b>{o.earnest_held_by && <span>Held by {o.earnest_held_by}</span>}</div>
        <div><span className="c-tl">Toward their costs<Tip id="seller-paid-costs" label="Seller-paid costs" title="Toward their costs (seller-paid costs)" /></span><b>{o.concessions ? `Up to ${fmt(o.concessions)}` : fmt(o.concessions)}</b></div>
        <div><span className="c-tl">Inspection period<Tip id="inspection-period" label="Inspection period" title="Inspection period" /></span><b>{o.inspection_days ? `${o.inspection_days} ${o.inspection_working_days ? "working days" : "days"}` : "—"}</b></div>
        <div><span className="c-tl">Closing date<Tip id="closing-date" label="Closing date" title="Closing date" /></span><b>{o.close_on ? `By ${day(o.close_on)}` : "—"}</b></div>
      </div>
    </section>
    {!!o.contingencies?.length && (
      <section className="p-card c-timeline" aria-labelledby="uc-h">
        <div className="p-row"><h2 id="uc-h">Before closing</h2><span className="p-sub">What the contract depends on</span></div>
        <ol>
          {o.contingencies.map((c) => (
            <li key={c}><span className="c-node" /><div><span className="c-tl-label">{c}</span></div></li>
          ))}
        </ol>
      </section>
    )}
    {net != null && <span className="p-fine">Net = price − what you pay toward their costs − your estimated selling costs. Estimates only.</span>}
    <div className="p-actions">
      <a className="p-btn2" href={ask("Question about our contract: ")}>Ask about it</a>
      <a className="p-btn" href={ZACK_TEL}>Call Zack</a>
    </div>
  </>);
}

// The "i" next to each offer term. Text lives in src/lib/answers.ts (short version).
function Tip({ id, label, title }: { id: string; label: string; title: string }) {
  const a = findAnswer(id);
  if (!a) return null;
  return <InfoTip label={label} title={title} lines={a.short ?? a.a} answerId={id} />;
}

function OffersHelp() {
  return (
    <Link href="/answers?topic=offers" className="p-card c-offer-more">
      <span className="c-empty-ic"><Icon d={ICON.book} size={22} /></span>
      <span><b>How to compare offers</b><span className="p-sub">Counteroffers, multiple offers and every term, in plain words</span></span>
      <span aria-hidden="true" className="ak-card-go">›</span>
    </Link>
  );
}

async function Market({ sb, area, selling: side }: { sb: SB; area: string | null; selling: boolean | Promise<boolean> }) {
  const [{ data: notes }, { data: sales }, news, selling] = await Promise.all([
    sb.from("market_notes").select("id,title,body,area,created_at").eq("published", true).order("created_at", { ascending: false }).limit(5),
    area ? sb.from("area_sales").select("id,street,beds,baths,sqft,sold_price,sold_on").eq("area", area).order("sold_on", { ascending: false }).limit(8) : Promise.resolve({ data: [] as never[] }),
    localNews(5),
    side,
  ]);
  const mine = (notes ?? []).filter((n) => !n.area || n.area === area);
  const prices = (sales ?? []).map((s) => Number(s.sold_price)).sort((a, b) => a - b);
  const median = prices.length ? prices[Math.floor((prices.length - 1) / 2)] : null;
  const ppsf = (sales ?? []).filter((s) => s.sqft).map((s) => Number(s.sold_price) / Number(s.sqft));
  const avgPpsf = ppsf.length ? Math.round(ppsf.reduce((a, b) => a + b, 0) / ppsf.length) : null;
  return (<>
    {!!sales?.length && (
      <section className="p-card">
        <div className="p-row"><span className="c-kicker">Recent sales in {area}</span><MarketTip /></div>
        <div className="p-stats">
          {median && <div><b>{short(median)}</b><span>middle price</span></div>}
          {avgPpsf && <div><b>${avgPpsf}</b><span>per sq ft</span></div>}
          <div><b>{sales.length}</b><span>recent sales</span></div>
        </div>
        <div className="c-sales">
          {sales.map((s) => (
            <div key={s.id} className="c-sale">
              <div><b>{s.street ?? "Nearby home"}</b><span className="p-sub">{[s.beds && `${s.beds} bd`, s.baths && `${s.baths} ba`, s.sqft && `${Number(s.sqft).toLocaleString()} sq ft`].filter(Boolean).join(" · ")}</span></div>
              <div className="c-sale-price"><b>{fmt(s.sold_price)}</b><span className="p-sub">Sold {day(s.sold_on)}</span></div>
            </div>
          ))}
        </div>
      </section>
    )}
    {mine.map((n) => (
      <section key={n.id} className="p-card c-update">
        <div className="c-update-head">
          <Avatar size="sm" />
          <div><b>{n.title}</b><span className="p-sub">From Zack · {new Date(n.created_at).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })}</span></div>
        </div>
        <p className="p-body">{n.body}</p>
      </section>
    ))}
    {!!news.length && (
      <section className="p-card p-flush">
        <h2>Huntsville this week</h2>
        {news.map((n) => (
          <a key={n.link} className="p-task p-link" href={n.link} target="_blank" rel="noopener noreferrer">
            <span className="p-task-text"><span>{n.title}</span><span className="p-sub">{NEWS_SOURCE}{n.date ? ` · ${new Date(n.date).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })}` : ""}</span></span>
            <Icon d={ICON.chevron} />
          </a>
        ))}
      </section>
    )}
    {!sales?.length && !mine.length && !news.length && <section className="p-card"><p className="p-body">Local market updates from Zack will show up here.</p></section>}
    <div className="p-actions"><a className="p-btn" href={ask(selling ? "What do these sales mean for my price? " : "What do these sales mean for my offer? ")}>Ask Zack what this means for you</a></div>
  </>);
}

function AgentCard() {
  return (
    <section className="p-card c-agent" aria-label="Your agent">
      <div className="c-agent-top">
        <Avatar size="lg" />
        <div><span className="c-kicker">Your agent</span><b>Zack Yother</b><span className="p-sub">Capstone Realty · 256-783-5077</span></div>
      </div>
      <div className="p-actions">
        <a className="p-btn2" href={ZACK_TEL}><Icon d={ICON.phone} /> Call</a>
        <a className="p-btn" href={ZACK_SMS}><Icon d={ICON.chat} /> Text Zack</a>
      </div>
      {contactCardOn() && (
        <a className="c-save-contact" href="/zack.vcf"><Icon d={ICON.book} size={16} /> Save Zack&rsquo;s contact<span className="p-sub">So texts from Zack always show his name</span></a>
      )}
    </section>
  );
}

function Shield() {
  return (
    <section className="p-note">
      <Icon d={ICON.shield} />
      <span>Zack receives and presents every offer and negotiates for you. Nothing is accepted without your OK.</span>
    </section>
  );
}
