import { changeWords, n0, shortDay, summarizeReach, type ReachRow } from "@/lib/reach";
import { saveReachDay, setShowReach } from "./actions";

const SOURCES = ["Zillow", "Realtor.com", "Homes.com", "Instagram", "Facebook", "Other"];
const yesterday = () => {
  const d = new Date(Date.now() - 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
};

// Console view of one listing's reach: what the seller sees, by site, plus a hand-entry row.
export function ReachPanel({ rows, address, dealId, shown }: { rows: ReachRow[]; address: string; dealId?: string; shown?: boolean }) {
  const s = summarizeReach(rows);
  return (
    <div className="reach">
      <h3>Listing reach {s?.sample && <span className="tag">sample numbers</span>}</h3>
      {s ? (<>
        <p className="muted">
          <b>{n0(s.week.views)}</b> views {shortDay(s.week.from)} to {shortDay(s.week.to)}{changeWords(s.change) ? `, ${changeWords(s.change)}` : ""}.
          {" "}Since {shortDay(s.since)}: {n0(s.total.views)} views, {n0(s.total.saves)} saves{s.total.shares ? `, ${n0(s.total.shares)} shares` : ""}.
        </p>
        <table>
          <thead><tr><th>Site</th><th>This week</th><th>Week before</th><th>All views</th><th>Saves</th><th>Shares</th></tr></thead>
          <tbody>{s.sources.map((x) => (
            <tr key={x.source}><td>{x.source}</td><td>{n0(x.week)}</td><td>{n0(x.prevWeek)}</td><td>{n0(x.views)}</td><td>{n0(x.saves)}</td><td>{x.shares ? n0(x.shares) : "–"}</td></tr>
          ))}</tbody>
        </table>
      </>) : <p className="muted">No numbers yet. Zillow&rsquo;s daily report emails fill this in each night once the routine is on, matched by address.</p>}
      {dealId && (
        <form action={setShowReach} className="inline">
          <input type="hidden" name="deal_id" value={dealId} /><input type="hidden" name="show" value={shown ? "0" : "1"} />
          <span className="muted">{shown ? "The seller sees this on their page." : "Hidden from the seller."}</span> <button className="link">{shown ? "Hide from seller" : "Show to seller"}</button>
        </form>
      )}
      <form action={saveReachDay} className="inline wrap-row">
        <input type="hidden" name="address" value={address} />
        <select name="source" defaultValue="Instagram" aria-label="Site">{SOURCES.map((x) => <option key={x}>{x}</option>)}</select>
        <input name="stat_date" type="date" defaultValue={yesterday()} aria-label="Day" />
        <input name="views" placeholder="Views" inputMode="numeric" required />
        <input name="saves" placeholder="Saves" inputMode="numeric" />
        <input name="shares" placeholder="Shares" inputMode="numeric" />
        <button>Save day</button>
      </form>
    </div>
  );
}
