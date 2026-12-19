import { changeWords, n0, shortDay, summarizeReach, type ReachRow } from "@/lib/reach";
import type { supabaseServer } from "@/lib/supabase-server";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
const ZACK_SMS = "sms:+12567835077";

// "Your listing's reach" on the seller's Home tab: one big number for the week, the trend, then
// each site as a bar. Leading with a single number and a direction is what people take in at a
// glance; the per-site bars answer "where are buyers seeing it" without a table.
export async function ListingReach({ sb, dealId }: { sb: SB; dealId: string }) {
  const { data } = await sb.from("listing_stats")
    .select("stat_date,source,views,saves,shares,origin")
    .eq("deal_id", dealId).order("stat_date", { ascending: true }).limit(2000);
  const s = summarizeReach((data ?? []) as ReachRow[]);
  if (!s) return null;
  const top = Math.max(...s.sources.map((x) => x.week || x.views), 1);
  const useWeek = s.sources.some((x) => x.week > 0);
  const trend = changeWords(s.change);
  return (
    <section className="p-card" aria-labelledby="reach-h">
      <div className="p-row">
        <h2 id="reach-h">Your listing&rsquo;s reach</h2>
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
