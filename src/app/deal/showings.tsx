import Link from "next/link";
import { TZ } from "@/lib/time";
import { average, tally, type SellerShowing, type SellerShowings } from "@/lib/showings";
import { DateTile, daysUntil, Icon, ICON, inWords, tileParts, ZACK_SMS } from "./card-bits";
import "./showings.css";

const ask = (text: string) => `${ZACK_SMS}?&body=${encodeURIComponent(text)}`;
const n = (c: number, one: string) => `${c} ${one}${c === 1 ? "" : "s"}`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" });
const dayTime = (iso: string) => { const t = tileParts(iso); return [t.weekday, t.time].filter(Boolean).join(", "); };

// The seller's Showings tab: how many, what's coming up, then each one with what the buyer's agent
// said. The count leads because it's the first thing a seller asks. Feedback is only what Zack has
// read and shared; a showing without any just shows its date, so nothing reads as a promise.
export function Showings({ s, street }: { s: SellerShowings; street: string }) {
  if (!s.past.length && !s.next.length) {
    return (
      <section className="p-card c-empty-sm">
        <span className="c-empty-ic"><Icon d={ICON.key} size={22} /></span>
        <h2>No showings yet</h2>
        <p className="p-sub">When an agent books one, the day and time show up here, along with what their buyers thought.</p>
      </section>
    );
  }
  const price = tally(s.shared.map((x) => x.feedback!.price)), stars = average(s.shared.map((x) => x.feedback!.rating));
  return (<>
    <section className="p-card" aria-labelledby="sh-h">
      <div className="p-row"><h2 id="sh-h">Your showings</h2>{s.sample && <span className="p-sample">Sample showings</span>}</div>
      <div className="sh-tiles">
        <div><b>{s.past.length}</b><span>{s.since ? `since ${shortDate(s.since)}` : "so far"}</span></div>
        <div><b>{s.next.length}</b><span>coming up</span></div>
        <div><b>{s.shared.length}</b><span>with feedback</span></div>
      </div>
      {s.shared.length > 1 && (price || stars != null) && (
        <dl className="sh-sum">
          {price && <div><dt>On the price</dt><dd>{price}</dd></div>}
          {stars != null && <div><dt>Average rating</dt><dd>{stars} of 5</dd></div>}
        </dl>
      )}
    </section>

    {s.next.length > 0 && (
      <section className="p-card" aria-labelledby="sh-next">
        <h2 id="sh-next">Coming up</h2>
        {s.next.map((x, i) => (
          <div key={i} className="c-next">
            <DateTile value={x.at} strong={i === 0} />
            <div className="c-next-text"><b>{dayTime(x.at)}</b><span className="p-sub">{inWords(daysUntil(x.at))}</span></div>
          </div>
        ))}
      </section>
    )}

    {s.past.length > 0 && (
      <section className="p-card sh-past" aria-labelledby="sh-past">
        <h2 id="sh-past">So far</h2>
        <ul>
          {s.past.map((x, i) => <li key={i}><Past x={x} /></li>)}
        </ul>
        <a className="p-btn2" href={ask(`Question about the showings at ${street}: `)}>Talk it over with Zack</a>
      </section>
    )}
    <p className="p-note"><Icon d={ICON.chat} size={16} /> <span>Buyers&rsquo; agents choose whether to leave feedback. When one does, Zack reads it before it’s shared here. Showings are counted when they&rsquo;re booked and not cancelled.</span></p>
  </>);
}

function Past({ x }: { x: SellerShowing }) {
  const f = x.feedback;
  const facts = f ? ([["Interested?", f.interest], ["Price", f.price], ["The showing", f.experience], ["Rating", f.rating ? `${f.rating} of 5` : null]] as const).filter(([, v]) => v) : [];
  return (<>
    <DateTile value={x.at} />
    <div className="sh-one">
      <b>{dayTime(x.at)}</b>
      {f && (<>
        {f.comment && <p className="sh-said">{f.comment}</p>}
        {facts.length > 0 && <dl className="sh-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      </>)}
    </div>
  </>);
}

// The same thing at a glance on Home: the count, the next one, and the latest comment.
// While the glance above already gives the count, this keeps to what's next and what was said.
export function ShowingsCard({ s, href, counted = false }: { s: SellerShowings; href: string; counted?: boolean }) {
  if (!s.past.length && !s.next.length) return null;
  const next = s.next[0], said = s.shared.find((x) => x.feedback!.comment);
  if (counted && !next && !said) return null;
  return (
    <section className="p-card" aria-labelledby="shc-h">
      <div className="p-row"><h2 id="shc-h">Showings</h2><Link className="c-more" href={href}>{s.shared.length ? "See the feedback" : "See them all"}</Link></div>
      {!counted && <div className="p-reach-big"><b>{s.past.length}</b><span>{s.past.length === 1 ? "showing" : "showings"} {s.since ? `since ${shortDate(s.since)}` : "so far"}{s.shared.length ? <span className="p-sub"> · {n(s.shared.length, "agent")} left feedback</span> : null}</span></div>}
      {next && (
        <div className="c-next">
          <DateTile value={next.at} strong />
          <div className="c-next-text"><span className="c-kicker">Next showing</span><b>{dayTime(next.at)}</b><span className="p-sub">{inWords(daysUntil(next.at))}</span></div>
        </div>
      )}
      {said && <p className="sh-said is-short"><span>{said.feedback!.comment}</span></p>}
    </section>
  );
}
