import Link from "next/link";
import type { supabaseServer } from "@/lib/supabase-server";
import { findAnswer } from "@/lib/answers";
import { daysBetween, FIRST_YEAR, homeownerReminders, HUB_TIPS, homesteadBy, SEASON_TASKS, seasonOf, todayCentral } from "@/lib/hub";
import { InfoTip } from "./info-tip";
import { HomesteadLine, Reminders, Seasonal, ShareZack } from "./hub-client";
import { Avatar, Icon, ICON, ZACK_SMS } from "./card-bits";

// RE Dashboard: the closed-deal version of the client's Home tab, matching the prototype's "Home Hub"
// screen, named "<first name>'s RE Dashboard" for clients (Zack, Dec 22). A buyer gets homeowner reminders, a first-year checklist and seasonal upkeep. Everyone who
// closed gets the neighborhood market, "what's next" and a way to pass Zack's name to a friend.
// Not built yet (need a data source or Zack's call): estimated home value and equity, local
// events, notification choices. See PROTOTYPE_GAPS.md.

type SB = Awaited<ReturnType<typeof supabaseServer>>;
const short = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function whenText(today: string, date: string): string {
  const n = daysBetween(today, date);
  const [y, m, d] = date.split("-").map(Number);
  const label = `${MON[m - 1]} ${d}${y !== Number(today.slice(0, 4)) ? `, ${y}` : ""}`;
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n < 14) return `${label} · in ${n} days`;
  if (n < 60) return `${label} · in ${Math.round(n / 7)} weeks`;
  return `${label} · in ${Math.round(n / 30.4)} months`;
}

function tip(id: string, label: string) {
  const a = findAnswer(id);
  if (!a) return null;
  return <InfoTip label={label} title={a.q} lines={a.short ?? a.a} answerId={id} topic="after" name={a.q} fine="General information, not advice. Every home is a little different." ask={`Hi Zack, a question about ${label.toLowerCase()}: `} />;
}

// The "i" for each line that has one. Each part is sent only the answers it can open.
const tipsFor = (rows: { tip?: string }[]): Record<string, React.ReactNode> => Object.fromEntries(rows.flatMap((r) => (r.tip ? [[r.tip, tip(r.tip, HUB_TIPS[r.tip])]] : [])));

// Seasonal upkeep, for anyone with a house: after closing, and past clients with no deal on file.
export function SeasonalUpkeep({ today }: { today: string }) {
  return <Seasonal start={seasonOf(today)} year={Number(today.slice(0, 4))} tips={tipsFor(Object.values(SEASON_TASKS).flat())} />;
}

// Buyer-only: reminders, first year, seasonal upkeep. Someone who bought land gets the dates that go
// with land, and nothing about filters, locks or living there.
export function OwnerSections({ dealId, closingOn, land = false, keep, hasVendors = true }: { dealId: string; closingOn: string | null; land?: boolean; keep: (q: string) => string; hasVendors?: boolean }) {
  const today = todayCentral();
  const items = homeownerReminders(closingOn, today, land).map((r) => {
    const [, m, d] = r.date.split("-").map(Number);
    return { ...r, month: MON[m - 1], day: String(d), when: whenText(today, r.date) };
  });
  const since = closingOn ? daysBetween(closingOn, today) : null;
  const nextIdx = since == null ? -1 : FIRST_YEAR.findIndex((f) => f.at > since);

  return (<>
    <Reminders dealId={dealId} items={items} today={today} tips={tipsFor(items)} land={land} />

    {!land && closingOn && since != null && since >= 0 && since <= 400 && (
      <section className="p-card c-timeline hub-year" aria-labelledby="hub-year-h">
        <div className="p-row"><h2 id="hub-year-h">Your first year</h2><span className="p-sub">What to tackle, and when</span></div>
        <ol>
          {FIRST_YEAR.map((f, i) => {
            const done = f.at <= since && i !== nextIdx;
            const isNext = i === nextIdx;
            // Time passing doesn't file the exemption, so this one is ticked only by them.
            if (f.tip === "homestead") return <HomesteadLine key={f.when} dealId={dealId} when={f.when} what={f.what} by={homesteadBy(closingOn)} past={homesteadBy(closingOn) < today} isNext={isNext} />;
            return (
              <li key={f.when} className={done ? "is-done" : isNext ? "is-next" : ""}>
                <span className="c-node">{done && <Icon d={ICON.check} size={13} />}</span>
                <div>
                  <span className="c-tl-label"><span><b className="hub-yr-when">{f.when}</b> · {f.what}</span>{isNext && <span className="c-now">Up next</span>}</span>
                </div>
                {f.tip && <span className="hub-yr-tip">{tip(f.tip, HUB_TIPS[f.tip])}</span>}
              </li>
            );
          })}
        </ol>
        <a className="c-reply" href={`${ZACK_SMS}?&body=${encodeURIComponent("Hi Zack, a question about the house: ")}`}>Questions? Text Zack</a>
      </section>
    )}

    {!land && <SeasonalUpkeep today={today} />}
    {hasVendors && <Link href={keep("/deal?tab=vendors")} className="p-card hs-near">
      <span className="c-empty-ic"><Icon d={ICON.phone} size={22} /></span>
      <span><b>Need help? Find a trusted pro</b><span className="p-sub">{land ? "Local pros that Zack trusts" : "Inspectors, HVAC, roofers and more that Zack trusts"}</span></span>
      <span aria-hidden="true" className="hs-near-go">›</span>
    </Link>}
  </>);
}

// What the numbers on a market card mean, behind one "i" beside its name.
export function MarketTip() {
  const a = findAnswer("market-numbers");
  return a && <InfoTip label="these numbers" title={a.q} lines={a.short ?? a.a} answerId={a.id} topic="selling" ask="Hi Zack, a question about the market near me: " />;
}

// Neighborhood market snapshot from the sales Zack enters (Console > Market), and the MLS feed later.
export async function MarketSnapshot({ sb, area, keep }: { sb: SB; area: string | null; keep: (q: string) => string }) {
  if (!area) return null;
  const since = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const { data } = await sb.from("area_sales").select("sold_price,sqft,sold_on").eq("area", area).gte("sold_on", since).order("sold_on", { ascending: false }).limit(200);
  const rows = data ?? [];
  if (!rows.length) return null;
  const prices = rows.map((r) => Number(r.sold_price)).filter(Boolean).sort((a, b) => a - b);
  const median = prices.length ? prices[Math.floor((prices.length - 1) / 2)] : null;
  const ppsf = rows.filter((r) => r.sqft && r.sold_price).map((r) => Number(r.sold_price) / Number(r.sqft));
  const avg = ppsf.length ? Math.round(ppsf.reduce((a, b) => a + b, 0) / ppsf.length) : null;
  return (
    <section className="p-card" aria-labelledby="hub-mkt-h">
      <div className="p-row"><span className="hub-tip-h"><h2 id="hub-mkt-h">Your neighborhood market</h2><MarketTip /></span><Link className="c-more" href={keep("/deal?tab=market")}>See sales</Link></div>
      <div className="p-stats">
        <div><b>{rows.length}</b><span>sold nearby</span></div>
        {median && <div><b>{short(median)}</b><span>middle price</span></div>}
        {avg && <div><b>${avg}</b><span>per sq ft</span></div>}
      </div>
      <span className="p-sub">{area}, last 90 days</span>
    </section>
  );
}

export function WhatsNext({ selling, land = false }: { selling: boolean; land?: boolean }) {
  return (<>
    <section className="p-card hub-next" aria-label="What's next">
      <div className="hub-next-row">
        <Avatar size="md" />
        <div><b>Thinking about what&rsquo;s next?</b><span className="p-sub">{selling ? "Buying again, investing or renting, Zack is here." : land ? "Building, buying more or selling, Zack is here." : "Refinancing, renovating or moving again, Zack is here."}</span></div>
      </div>
      <a className="p-btn2" href={`${ZACK_SMS}?&body=${encodeURIComponent("Hi Zack, I'm thinking about what's next: ")}`}><Icon d={ICON.chat} /> Talk to Zack</a>
    </section>
    <section className="p-card hub-refer" aria-labelledby="hub-refer-h">
      <b id="hub-refer-h">Know someone who&rsquo;s moving?</b>
      <span>Introduce them to Zack. The best compliment is a friend&rsquo;s name.</span>
      <ShareZack />
      <span className="hub-private"><Icon d={ICON.lock} size={14} /> Your friend gets their own private sign-in. They won&rsquo;t see your home, documents or anything else on your dashboard.</span>
    </section>
  </>);
}
