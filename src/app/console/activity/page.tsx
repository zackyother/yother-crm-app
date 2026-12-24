import Link from "next/link";
import { requireAgent } from "@/lib/supabase-server";
import { splitAddress, isSearchPlaceholder } from "@/app/deal/card-bits";
import { clock, dayName, lastOn, NOUN, said, STAND, standLine, visitsOf, type ActPerson, type ActReport } from "@/lib/activity";

export const metadata = { title: "Client activity · Yother Realty" };

type View = "all" | "in" | "waiting" | "none";
const VIEWS: { key: View; label: string; empty: string }[] = [
  { key: "all", label: "Invited", empty: "Nobody’s been invited yet. Send a client their link from Deals." },
  { key: "in", label: "Signed in", empty: "Nobody has signed in yet." },
  { key: "waiting", label: "Not in yet", empty: "Everyone you invited has signed in." },
  { key: "none", label: "Not invited", empty: "Every client on a deal has been invited." },
];
const inView = (v: View, p: ActPerson) => v === "all" ? p.status !== "none" : v === "waiting" ? p.status === "invited" || p.status === "signed_up" : p.status === v;

const shown = (name: string) => name.replace(/^\s*Sample:\s*/i, "");
const initials = (name: string) => shown(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
function home(p: ActPerson): string {
  const d = p.deals[0];
  if (!d) return "No deal yet";
  const what = d.status === "closed" ? (d.kind === "sell" ? "Sold" : "Bought") : d.kind === "sell" ? "Selling" : "Buying";
  const where = d.kind === "buy" && isSearchPlaceholder(d.address) ? "still searching" : splitAddress(d.address)[0];
  const more = p.deals.filter((x) => x.status === "active").length - 1;
  return `${what} · ${where}${more > 0 ? ` +${more}` : ""}`;
}
const change = (now: number, before: number) => now === before ? "same as last week" : `${now > before ? "up" : "down"} from ${before} last week`;

// Client activity: who has turned on their page, when they were last on and what they opened.
// Everything comes from client_activity_report(); Zack's own visits are never in it.
export default async function Activity({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show: raw } = await searchParams;
  const show: View = VIEWS.some((v) => v.key === raw) ? (raw as View) : "all";
  const { sb } = await requireAgent();
  const { data, error } = await sb.rpc("client_activity_report");
  if (error || !data) {
    return (<><h1>Client activity</h1><p className="card">Client activity couldn&rsquo;t load just now. Refresh in a minute.</p></>);
  }
  const { totals: t, top, people } = data as ActReport;
  const list = people.filter((p) => inView(show, p));
  const most = Math.max(1, ...top.map((x) => x.n));

  return (
    <div className="ca">
      <h1>Client activity</h1>
      <p className="muted ca-lead">Who&rsquo;s on their page, and what they open. Your own visits never count.</p>

      <div className="tiles ca-tiles">
        <div><b>{t.signed_in}<small> of {t.invited}</small></b><span>invited clients signed in</span></div>
        <div><b>{t.week}</b><span>on in the last 7 days<em>{change(t.week, t.week_before)}</em></span></div>
        <div><b>{t.visits}</b><span>visits in the last 7 days<em>{change(t.visits, t.visits_before)}</em></span></div>
      </div>

      <nav className="views" aria-label="Which clients">
        {VIEWS.map((v) => (
          <Link key={v.key} href={v.key === "all" ? "/console/activity" : `/console/activity?show=${v.key}`} aria-current={show === v.key ? "page" : undefined}>
            {v.label} <span className="count">{people.filter((p) => inView(v.key, p)).length}</span>
          </Link>
        ))}
      </nav>

      <div className="ca-cols">
        <div>
          {!list.length && <p className="card muted">{VIEWS.find((v) => v.key === show)?.empty}</p>}
          <ul className="ca-list">
            {list.map((p) => {
              const deal = p.deals.find((d) => d.status === "active") ?? p.deals[0];
              const see = <a className="ca-see" href={`/deal?as=${p.id}`} target="_blank" rel="noopener" aria-label={`View as ${shown(p.name)}`}>View as client</a>;
              const head = (
                <>
                  <span className={`ca-av is-${p.status}`} aria-hidden="true">{initials(p.name)}</span>
                  <span className="ca-who"><b>{shown(p.name)}</b><span>{home(p)}</span></span>
                </>
              );
              if (p.status !== "in") {
                return (
                  <li key={p.id} className="ca-row">
                    <div className="ca-top">{head}</div>{see}
                    <div className="ca-line"><span className={`ca-pill is-${p.status}`}>{STAND[p.status]}</span><span>{standLine(p)}</span>
                      {deal && p.status === "none" && deal.status === "active" && <Link href={`/console/deals?open=${deal.id}#deal-${deal.id}`}>Get their link</Link>}
                    </div>
                  </li>
                );
              }
              const peak = Math.max(1, ...p.days);
              return (
                <li key={p.id} className="ca-row">
                  <details>
                    <summary>
                      <span className="ca-top">{head}</span>
                      <span className="ca-line">
                        <span className="ca-last"><b>{p.last_at ? lastOn(p.last_at) : ""}</b><span>{p.visits30} {p.visits30 === 1 ? "visit" : "visits"} in 30 days</span></span>
                        <span className="ca-days" role="img" aria-label={`On their page ${p.days.filter(Boolean).length} of the last 14 days`}>
                          {p.days.map((n, i) => {
                            const d = new Date(Date.now() - (13 - i) * 86400000).toISOString();
                            return <i key={i} className={n ? "on" : ""} style={n ? { height: `${Math.round(30 + 70 * (n / peak))}%` } : undefined} title={`${dayName(d)}: ${n ? `${n} ${n === 1 ? "thing" : "things"} opened` : "not on"}`} />;
                          })}
                        </span>
                        <span className="ca-chev" aria-hidden="true">›</span>
                      </span>
                    </summary>
                    <div className="ca-hist">
                      {visitsOf(p.events).slice(0, 12).map((v, i) => (
                        <div key={i} className="ca-visit">
                          <span className="ca-when">{dayName(v.at)}</span>
                          <ul>{v.items.map((e, j) => <li key={j}><time dateTime={e.at}>{clock(e.at)}</time><span>{said(e)}{p.deals.length > 1 && e.d && ["home", "offers", "docs", "document"].includes(e.a) ? <em> · {/\d/.test(e.d) ? e.d : "Next home"}</em> : null}</span></li>)}</ul>
                        </div>
                      ))}
                      {!p.events?.length && <p className="muted">Signed in more than 90 days ago, nothing since.</p>}
                    </div>
                  </details>
                  {see}
                </li>
              );
            })}
          </ul>
        </div>

        <aside className="card ca-most" aria-labelledby="most-h">
          <h2 id="most-h">What clients use most</h2>
          <p className="muted">Last 30 days</p>
          {top.length ? (
            <ol>{top.map((x) => (
              <li key={x.a}>
                <span>{NOUN[x.a] ?? x.a}</span><b>{x.n}</b>
                <i style={{ width: `${Math.max(3, Math.round((x.n / most) * 100))}%` }} />
                <small>{x.people} {x.people === 1 ? "client" : "clients"}</small>
              </li>
            ))}</ol>
          ) : <p className="muted">Fills in as clients open their pages.</p>}
        </aside>
      </div>
    </div>
  );
}
