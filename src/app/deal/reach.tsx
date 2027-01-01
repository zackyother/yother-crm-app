import { changeWords, n0, shortDay, summarizeReach, weekByDay, type ReachRow } from "@/lib/reach";
import { findAnswer } from "@/lib/answers";
import { everyRow } from "@/lib/every-row";
import { InfoTip } from "./info-tip";
import type { supabaseServer } from "@/lib/supabase-server";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
const ZACK_SMS = "sms:+12567835077";

// Every day's numbers for this listing. A year of five sites is more than Supabase hands over at once.
// If the read fails the card and its tiles stay away: no numbers, and nothing that says zero.
export const reachRows = (sb: SB, dealId: string) =>
  everyRow<ReachRow>(() => sb.from("listing_stats").select("stat_date,source,views,saves,shares,origin").eq("deal_id", dealId).order("stat_date").order("id"))
    .catch((e) => { console.error("listing_stats", e); return [] as ReachRow[]; });

// "Your listing's reach" on the seller's Home tab: one big number for the week, the trend, then
// each site as a bar. Leading with a single number and a direction is what people take in at a
// glance; the per-site bars answer "where are buyers seeing it" without a table.
export function ListingReach({ rows }: { rows: ReachRow[] }) {
  const s = summarizeReach(rows);
  if (!s) return null;
  const days = weekByDay(rows), high = Math.max(...days.map((d) => d.views ?? 0), 1);
  const top = Math.max(...s.sources.map((x) => x.week || x.views), 1);
  const useWeek = s.sources.some((x) => x.week > 0);
  const trend = changeWords(s.change), what = findAnswer("listing-views");
  return (
    <section className="p-card" id="reach" aria-labelledby="reach-h">
      <div className="p-row">
        <span className="hub-tip-h"><h2 id="reach-h">Your listing&rsquo;s reach</h2>{what && <InfoTip label="views and saves" title={what.q} lines={what.a} answerId={what.id} topic="selling" name={what.q} fine="General information, not advice. Each site counts a little differently." ask="Hi Zack, a question about my listing's views: " />}</span>
        {s.sample && <span className="p-sample">Sample numbers</span>}
      </div>
      <div className="p-reach-big">
        <b>{n0(s.week.views)}</b>
        <span>views this week <span className="p-sub">({shortDay(s.week.from)} to {shortDay(s.week.to)})</span></span>
      </div>
      {(trend || s.week.saves > 0) && (
        <p className={`p-reach-trend${s.change != null && s.change >= 3 ? " up" : s.change != null && s.change <= -3 ? " down" : ""}`}>
          {trend && <>{s.change != null && s.change >= 3 ? "▲ " : s.change != null && s.change <= -3 ? "▼ " : ""}{trend[0].toUpperCase() + trend.slice(1)}</>}
          {trend && s.week.saves > 0 && " · "}
          {s.week.saves > 0 && `${n0(s.week.saves)} saved it`}
        </p>
      )}
      {days.length > 0 && (
        <ol className="rd-week" aria-label="Views each day this week">
          {days.map((d, i) => (
            <li key={d.date} className={i === 6 ? "is-last" : ""}>
              <span className="rd-num">{d.views == null ? <><span aria-hidden="true">–</span><span className="sr-only">Not in yet</span></> : n0(d.views)}</span>
              <span className="rd-bar" style={{ height: d.views ? Math.max(3, Math.round((d.views / high) * 56)) : 0 }} />
              <span className="rd-day">{d.label}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="p-bars">
        {s.sources.map((x) => {
          const v = useWeek ? x.week : x.views;
          return (
            <div key={x.source} className="p-bar-row">
              <span className="p-bar-name">{x.source}</span>
              <span className="p-bar"><span style={{ width: `${Math.max(3, Math.round((v / top) * 100))}%` }} /></span>
              <span className="p-bar-num">{n0(v)}</span>
            </div>
          );
        })}
      </div>
      <p className="p-sub">
        Since {shortDay(s.since)}: {n0(s.total.views)} views{s.total.saves ? ` · ${n0(s.total.saves)} saves` : ""}{s.total.shares ? ` · ${n0(s.total.shares)} shares` : ""}
      </p>
      <span className="p-fine">Each site reports to Zack once a day, so these run a day behind. A save means a shopper bookmarked your home to come back to.</span>
      <a className="p-btn2" href={`${ZACK_SMS}?&body=${encodeURIComponent("Question about my listing's views: ")}`}>Ask Zack what this means</a>
    </section>
  );
}
