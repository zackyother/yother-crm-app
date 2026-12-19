import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { showCentral } from "@/lib/time";
import { localNews, NEWS_SOURCE } from "@/lib/news";
import { Documents } from "./documents";

const ZACK_SMS = "sms:+12567835077";
const ZACK_TEL = "tel:+12567835077";
const fmt = (n?: number | null) => (n == null ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));
const short = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`);
const day = (d?: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "—");
const ask = (text: string) => `${ZACK_SMS}?&body=${encodeURIComponent(text)}`;

type Search = { tab?: string; offer?: string };

// What a client sees after opening the link in a text: their deal only (enforced by the database).
// Laid out like the Seller Portal Prototype: Home, Offers and Market tabs on a phone-sized page.
export default async function DealPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { tab = "home", offer: pickedOffer } = await searchParams;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");

  const { data: deals } = await sb.from("deals")
    .select("id,kind,status,address,price,stage,stage_names,next_deadline_at,next_deadline_label,latest_update,latest_update_at,market_area,closing_on")
    .in("status", ["active", "closed"])
    .order("status", { ascending: true })            // "active" sorts before "closed"
    .order("closing_on", { ascending: false, nullsFirst: false });
  // An active deal comes first. Once everything has closed, the hub stays open on the latest closed
  // deal, so clients can still reach their documents.
  const deal = deals?.[0];
  const selling = deal?.kind === "sell";
  const closed = deal?.status === "closed";

  if (!deal) {
    return (
      <div className="p-shell">
        <header className="p-hero"><span className="p-eyebrow">Zack Yother · Capstone Realty</span><span className="p-title">Nothing active right now</span></header>
        <main className="p-main">{await Documents({ sb })}<AgentCard /></main>
      </div>
    );
  }

  const stages: string[] = deal.stage_names;
  const pct = Math.round((deal.stage / stages.length) * 100);
  const tabs = [
    { key: "home", label: "Home", icon: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /> },
    ...(selling && !closed ? [{ key: "offers", label: "Offers", icon: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h7M9 17h5" /></> }] : []),
    { key: "docs", label: "Documents", icon: <><path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></> },
    { key: "market", label: "Market", icon: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></> },
  ];
  const current = tabs.some((t) => t.key === tab) ? tab : "home";

  return (
    <div className="p-shell">
      {current === "home" && (
        <header className="p-hero">
          <div className="p-row"><span className="p-eyebrow">{closed ? (selling ? "Sold" : "Your home") : selling ? "Your listing" : "Your purchase"}</span>{deal.price && <span className="p-pill">{fmt(deal.price)}</span>}</div>
          <span className="p-title">{deal.address}</span>
          {closed ? (
            <div className="p-row p-small"><span>Closed{deal.closing_on ? ` ${day(deal.closing_on)}` : ""}. Your papers stay in Documents.</span></div>
          ) : (<>
            <div className="p-row p-small"><span>Stage {deal.stage} of {stages.length} · {stages[deal.stage - 1]}</span><span>{pct}%</span></div>
            <div className="p-track"><div style={{ width: `${pct}%` }} /></div>
          </>)}
        </header>
      )}
      {current !== "home" && (
        <header className="p-head">
          <div><h1>{current === "offers" ? "Offers" : current === "docs" ? "Your documents" : "Your market"}</h1>
            <span className="p-sub">{current === "offers" ? "Presented by Zack Yother" : current === "docs" ? "Kept here for good, even after closing" : deal.market_area ? `${deal.market_area} and around Huntsville` : "Around Huntsville"}</span></div>
          <Avatar small />
        </header>
      )}

      <main className="p-main">
        {current === "home" && await Home({ sb, deal })}
        {current === "offers" && await Offers({ sb, dealId: deal.id, picked: pickedOffer })}
        {current === "docs" && await Documents({ sb })}
        {current === "market" && await Market({ sb, area: deal.market_area })}
      </main>

      <nav className="p-tabs" aria-label="Main">
        {tabs.map((t) => (
          <Link key={t.key} href={`/deal?tab=${t.key}`} className={t.key === current ? "on" : ""}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{t.icon}</svg>{t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

type SB = Awaited<ReturnType<typeof supabaseServer>>;
type DealRow = { id: string; latest_update: string | null; latest_update_at: string | null; next_deadline_label: string | null; next_deadline_at: string | null };

async function Home({ sb, deal }: { sb: SB; deal: DealRow }) {
  const { data: steps } = await sb.from("deal_steps").select("label,due_at,done").eq("deal_id", deal.id).order("sort");
  const open = (steps ?? []).filter((s) => !s.done);
  const doneCount = (steps ?? []).length - open.length;
  return (<>
    {deal.next_deadline_label && (
      <section className="p-note">
        <Icon d="M12 8v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />
        <span><b>Next: {deal.next_deadline_label}</b>{deal.next_deadline_at && <><br />{showCentral(deal.next_deadline_at)}</>}</span>
      </section>
    )}
    {deal.latest_update && (
      <section className="p-card">
        <span className="p-label">Latest from Zack{deal.latest_update_at ? ` · ${showCentral(deal.latest_update_at)}` : ""}</span>
        <p className="p-body">{deal.latest_update}</p>
      </section>
    )}
    {!!steps?.length && (
      <section className="p-card p-flush">
        <div className="p-row"><h2>Your next steps</h2><span className="p-sub">{doneCount} of {steps.length} done</span></div>
        {steps.map((s, i) => (
          <div key={i} className={`p-task${s.done ? " is-done" : ""}`}>
            <span className="p-dot">{s.done && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>}</span>
            <span className="p-task-text"><span>{s.label}</span>{s.due_at && !s.done && <span className="p-sub">Due {showCentral(s.due_at)}</span>}</span>
          </div>
        ))}
      </section>
    )}
    <AgentCard />
    <form action="/logout" method="post" className="p-signout"><button className="link">Sign out</button></form>
  </>);
}

async function Offers({ sb, dealId, picked }: { sb: SB; dealId: string; picked?: string }) {
  const { data: offers } = await sb.from("offers")
    .select("id,label,price,financing,concessions,est_costs,net_to_seller,status,earnest_money,inspection_days,close_on")
    .eq("deal_id", dealId).neq("status", "declined").order("price", { ascending: false });
  if (!offers?.length) {
    return (<>
      <Shield />
      <section className="p-card"><p className="p-body">No offers yet. You&rsquo;ll get a text from Zack the moment one comes in.</p></section>
      <AgentCard />
    </>);
  }
  const cur = offers.find((o) => o.id === picked) ?? offers[0];
  const status = (s: string) => (s === "approved" ? "Accepted" : s === "countered" ? "Countered" : null);
  return (<>
    <Shield />
    <div className="p-offers">
      {offers.map((o, i) => (
        <Link key={o.id} href={`/deal?tab=offers&offer=${o.id}`} className={`p-offer${o.id === cur.id ? " on" : ""}`}>
          <span className="p-sub">{[o.label || `Offer ${String.fromCharCode(65 + i)}`, status(o.status)].filter(Boolean).join(" · ")}</span>
          <span className="p-offer-price">{o.price ? short(o.price) : "—"}</span>
        </Link>
      ))}
    </div>
    <section className="p-card p-table">
      <div><span>Financing</span><span>{cur.financing || "—"}</span></div>
      <div><span>Earnest money</span><span>{fmt(cur.earnest_money)}</span></div>
      <div><span>You pay toward their costs</span><span>{fmt(cur.concessions)}</span></div>
      <div><span>Inspection period</span><span>{cur.inspection_days ? `${cur.inspection_days} days` : "—"}</span></div>
      <div><span>Closing date</span><span>{day(cur.close_on)}</span></div>
      <div className="p-total"><span>Est. net before payoff</span><span>{fmt(cur.net_to_seller)}</span></div>
    </section>
    <span className="p-fine">Net = price − what you pay toward their costs − your estimated selling costs. Estimates only.</span>
    <div className="p-actions">
      <a className="p-btn2" href={ask(`Question about the ${cur.price ? short(cur.price) : ""} offer: `)}>Ask about it</a>
      <a className="p-btn" href={ZACK_TEL}>Talk strategy</a>
    </div>
  </>);
}

async function Market({ sb, area }: { sb: SB; area: string | null }) {
  const [{ data: notes }, { data: sales }, news] = await Promise.all([
    sb.from("market_notes").select("id,title,body,area,created_at").eq("published", true).order("created_at", { ascending: false }).limit(5),
    area ? sb.from("area_sales").select("id,street,beds,baths,sqft,sold_price,sold_on").eq("area", area).order("sold_on", { ascending: false }).limit(8) : Promise.resolve({ data: [] as never[] }),
    localNews(5),
  ]);
  const mine = (notes ?? []).filter((n) => !n.area || n.area === area);
  const prices = (sales ?? []).map((s) => Number(s.sold_price)).sort((a, b) => a - b);
  const median = prices.length ? prices[Math.floor((prices.length - 1) / 2)] : null;
  const ppsf = (sales ?? []).filter((s) => s.sqft).map((s) => Number(s.sold_price) / Number(s.sqft));
  const avgPpsf = ppsf.length ? Math.round(ppsf.reduce((a, b) => a + b, 0) / ppsf.length) : null;
  return (<>
    {!!sales?.length && (
      <section className="p-card">
        <span className="p-label">Recent sales in {area}</span>
        <div className="p-stats">
          {median && <div><b>{short(median)}</b><span>middle price</span></div>}
          {avgPpsf && <div><b>${avgPpsf}</b><span>per sq ft</span></div>}
          <div><b>{sales.length}</b><span>recent sales</span></div>
        </div>
        <div className="p-table p-tight">
          {sales.map((s) => (
            <div key={s.id}>
              <span>Sold {day(s.sold_on)}{s.street ? ` · ${s.street}` : ""}<br /><span className="p-sub">{[s.beds && `${s.beds} bd`, s.baths && `${s.baths} ba`, s.sqft && `${Number(s.sqft).toLocaleString()} sf`].filter(Boolean).join(" / ")}</span></span>
              <span><b>{fmt(s.sold_price)}</b></span>
            </div>
          ))}
        </div>
      </section>
    )}
    {mine.map((n) => (
      <section key={n.id} className="p-card">
        <span className="p-label">From Zack · {new Date(n.created_at).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })}</span>
        <h2>{n.title}</h2>
        <p className="p-body">{n.body}</p>
      </section>
    ))}
    {!!news.length && (
      <section className="p-card p-flush">
        <h2>Huntsville this week</h2>
        {news.map((n) => (
          <a key={n.link} className="p-task p-link" href={n.link} target="_blank" rel="noopener noreferrer">
            <span className="p-task-text"><span>{n.title}</span><span className="p-sub">{NEWS_SOURCE}{n.date ? ` · ${new Date(n.date).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })}` : ""}</span></span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5B6672" strokeWidth="2" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </a>
        ))}
      </section>
    )}
    {!sales?.length && !mine.length && !news.length && <section className="p-card"><p className="p-body">Local market updates from Zack will show up here.</p></section>}
    <div className="p-actions"><a className="p-btn" href={ask("What's my home worth in today's market? ")}>Ask Zack what this means for you</a></div>
  </>);
}

function Avatar({ small }: { small?: boolean }) {
  return <span className={`p-avatar${small ? " sm" : ""}`} aria-hidden="true">ZY</span>;
}

function AgentCard() {
  return (
    <section className="p-card p-agent">
      <Avatar />
      <div className="p-task-text"><span className="p-sub">Your agent</span><b>Zack Yother</b><span className="p-sub">Capstone Realty · 256-783-5077</span></div>
      <a className="p-btn2 p-btn-sm" href={ZACK_SMS}>Text</a>
    </section>
  );
}

function Shield() {
  return (
    <section className="p-note">
      <Icon d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" />
      <span>Zack receives and presents every offer and negotiates for you. Nothing is accepted without your OK.</span>
    </section>
  );
}

function Icon({ d }: { d: string }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ flex: "none", marginTop: 1 }}><path d={d} /></svg>;
}
