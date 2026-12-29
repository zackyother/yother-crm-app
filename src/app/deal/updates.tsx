import { Icon, ICON } from "./card-bits";
import { InfoTip } from "./info-tip";
import { findAnswer, forAgent } from "@/lib/answers";
import { say, type Who } from "@/lib/snap-wording";
import { must, type supabaseServer } from "@/lib/supabase-server";
import { earlierUpdates, postedOn, UPDATES, WIRE, type Update } from "@/lib/updates";
import "./updates.css";

type SB = Awaited<ReturnType<typeof supabaseServer>>;

// The agent's updates on one deal, newest first. None where this database doesn't keep them yet (0039).
// Any other failed read is a failed page, never "no updates".
export async function dealUpdates(sb: SB, dealId: string): Promise<Update[]> {
  const r = await sb.from("deal_updates").select("id,body,posted_at").eq("deal_id", dealId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50);
  if (r.error && ["PGRST205", "42P01"].includes(r.error.code)) return [];
  return (must(r) ?? []) as Update[];
}

// Under the latest update (prototype "Zack's updates"): the two before it in full, the rest behind one
// tap. After closing they all wait behind the tap, since the story is over.
export function EarlierUpdates({ rows, latest, closed }: { rows: Update[]; latest: string | null; closed: boolean }) {
  const past = earlierUpdates(rows, latest);
  if (!past.length) return null;
  const open = closed ? [] : past.slice(0, 2), rest = past.slice(open.length);
  const list = (items: Update[]) => (
    <ul className="u-list">
      {items.map((u) => <li key={u.id}><p>{u.body}</p>{u.posted_at && <time className="p-sub" dateTime={u.posted_at}>{postedOn(u.posted_at)}</time>}</li>)}
    </ul>
  );
  return (
    <div className="u-past">
      {!!open.length && <><h3>{UPDATES.earlier}</h3>{list(open)}</>}
      {!!rest.length && (
        <details className="u-more">
          <summary><span>{open.length ? UPDATES.older.replace("{n}", String(rest.length)) : `${UPDATES.earlier} (${rest.length})`}</span><span className="c-chev"><Icon d={ICON.chevron} size={16} /></span></summary>
          {list(rest)}
        </details>
      )}
    </div>
  );
}

// Under contract (prototype "Under contract"): fake wiring instructions are the most expensive thing
// that can go wrong for a client, so the warning is on the page and not only in the answers.
export function WireWarning({ selling, who }: { selling: boolean; who: Who }) {
  const words = WIRE[selling ? "sell" : "buy"], a = findAnswer(WIRE.answer);
  return (
    <section className="p-card u-wire" aria-labelledby="wire-h">
      <span className="u-wire-ic"><Icon d={ICON.shield} size={20} /></span>
      <div>
        <span className="u-wire-h"><h2 id="wire-h">{words.title}</h2>{a && <InfoTip label={WIRE.tip} title={forAgent(a.q, who.agent)} lines={a.a.map((l) => forAgent(l, who.agent))} answerId={a.id} topic="closing" ask={say(WIRE.ask, who)} />}</span>
        <p>{say(words.body, who)}</p>
      </div>
    </section>
  );
}
