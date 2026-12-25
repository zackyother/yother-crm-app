import type { SupabaseClient } from "@supabase/supabase-js";
import { showCentral } from "@/lib/time";
import { ANSWERED } from "@/lib/vault-mail";
import { addressKey, matchLoop, type DealLite } from "@/lib/vault-rules";
import { answerDotloopDeal } from "./connect-actions";

type Item = { item_key: string; attachment_name: string; subject: string | null; loop_address: string | null; status: string; note: string | null; received_at: string | null; updated_at: string };
type Loop = Item & { papers: string[]; goesTo: string[]; why?: string; another: boolean };
type Waiting = { waiting: Loop[]; answered: Item[]; failed: boolean };

// Dotloop deals the vault hasn't seen before, with the papers held for each and the deals they'd go to.
// Answers from the last week stay listed so a wrong tap can be undone.
export async function loopsWaiting(sb: SupabaseClient): Promise<Waiting> {
  const cols = "item_key,attachment_name,subject,loop_address,status,note,received_at,updated_at";
  const [loops, held, deals] = await Promise.all([
    sb.from("vault_mail_items").select(cols).like("item_key", "loop:%").neq("item_key", "loop:start").order("updated_at", { ascending: false }).limit(1000),
    sb.from("vault_mail_items").select(cols).like("item_key", "%|loop:%").eq("status", "no_deal").order("received_at", { ascending: false }).limit(1000),
    sb.from("deals").select("id,kind,address,status,created_at"),
  ]);
  const all = (loops.data ?? []) as Item[];
  const okayed = new Set(all.filter((l) => l.status === "filed").map((l) => addressKey(l.loop_address)));
  const weekAgo = Date.now() - 7 * 86400000;
  const waiting = all.filter((l) => l.status === "no_deal").map((l) => {
    const m = matchLoop(l.loop_address ?? "", (deals.data ?? []) as DealLite[]);
    return {
    ...l,
    papers: ((held.data ?? []) as Item[]).filter((p) => p.item_key.endsWith(`|${l.item_key}`)).map((p) => p.attachment_name),
    goesTo: m.deals.map((d) => `${d.address} (${d.kind === "buy" ? "buying" : "selling"})`), why: m.why,
    another: !!addressKey(l.loop_address) && okayed.has(addressKey(l.loop_address)),
    };
  });
  const answered = all.filter((l) => l.status === "skipped" ? new Date(l.updated_at).getTime() > weekAgo : l.status === "filed" && l.note === ANSWERED && new Date(l.updated_at).getTime() > weekAgo);
  return { waiting, answered, failed: !!(loops.error || held.error || deals.error) };
}

const Answer = ({ k, answer, children, link }: { k: string; answer: string; children: React.ReactNode; link?: boolean }) => (
  <form action={answerDotloopDeal}>
    <input type="hidden" name="key" value={k} /><input type="hidden" name="answer" value={answer} />
    <button className={link ? "link" : undefined}>{children}</button>
  </form>
);

export function DotloopWaiting({ waiting, answered, failed }: Waiting) {
  return (<>
    {failed && <p className="card warn"><b>Couldn&rsquo;t load the Dotloop papers waiting for your OK.</b> Refresh this page to try again.</p>}
    {waiting.length > 0 && <h2>Papers waiting for your OK <span className="tag">{waiting.length}</span></h2>}
    {waiting.map((l) => {
      const one = l.papers.length === 1;
      return (
        <div className="card dl-wait" key={l.item_key}>
          <h3>{l.loop_address ?? l.subject ?? "Dotloop deal with no address"}</h3>
          <p>Did you share {one ? "this paper" : "these papers"} from Dotloop? {l.received_at && <span className="muted">Arrived {showCentral(l.received_at)}.</span>}</p>
          <ul>{l.papers.map((p, i) => <li key={i}>{p}</li>)}</ul>
          <p>{l.goesTo.length ? <>{one ? "It goes" : "They go"} to <b>{l.goesTo.join(" and ")}</b>{l.goesTo.length > 1 ? ". Each paper goes only to the side it belongs to, and one that doesn\u2019t say waits for you here" : ""}.</> : `${l.why}. Until then ${one ? "it waits" : "they wait"} here.`}</p>
          {l.another && <p className="dl-care"><b>Look twice.</b> You&rsquo;ve already okayed a different Dotloop deal at this address.</p>}
          <p className="muted">Clients can&rsquo;t see {one ? "it" : "them"} yet. Say yes and {one ? "it posts" : "they post"} within 15 minutes, and later papers from this Dotloop deal post by themselves.</p>
          <div className="dl-answer"><Answer k={l.item_key} answer="yes">Yes, I shared {one ? "it" : "them"}</Answer><Answer k={l.item_key} answer="no" link>Not mine</Answer></div>
        </div>
      );
    })}
    {answered.map((l) => (
      <div className="card dl-no" key={l.item_key}>
        <span className="muted">{l.status === "filed" ? <>You okayed Dotloop papers for {l.loop_address ?? "an unnamed deal"}. They post by themselves now.</> : <>You said the Dotloop papers for {l.loop_address ?? "an unnamed deal"} aren&rsquo;t yours. Clients won&rsquo;t see them.</>}</span>
        <Answer k={l.item_key} answer="undo" link>Undo</Answer>
      </div>
    ))}
  </>);
}
