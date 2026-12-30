import Link from "next/link";
import type { supabaseServer } from "@/lib/supabase-server";
import { must, need } from "@/lib/supabase-server";
import { homeOnOffer } from "@/lib/buying";
import { byDay, HAPPENED, historyOf, KINDS, kindWord, type Entry, type Kind } from "@/lib/happened";
import { getMlsSettings } from "@/lib/mls";
import type { SellerShowings } from "@/lib/showings";
import { say, telOf, who } from "@/lib/snap-wording";
import { CLOSING_STEP } from "@/lib/stages";
import { TZ } from "@/lib/time";
import { postedOn } from "@/lib/updates";
import { tourName, type Tour } from "./buying";
import { Icon, ICON, splitAddress } from "./card-bits";
import { dealUpdates } from "./updates";
import "./happened.css";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
type Deal = { id: string; kind: string; status: string; address: string | null; latest_update: string | null; latest_update_at: string | null; closing_on: string | null };
type Answer = { data: unknown; error: { message: string; code?: string } | null };

const AT_ONCE = 30;
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

// The dates from 0040, where this database has them. Without them those entries just stay out.
async function dated<T>(ask: (extra: string) => PromiseLike<Answer>, extra: string): Promise<T[]> {
  const r = await ask(`,${extra}`);
  return (must(r.error?.code === "42703" ? await ask("") : r) ?? []) as T[];
}

// "Everything that's happened" (prototype "activity"): one deal's story, newest first. Only what the
// client can already see on their page: shared papers, showings and feedback Zack has shared, offers
// that aren't declined on a sale, his updates and finished steps.
export async function Happened({ sb, deal, show, keep, showings, tours }: { sb: SB; deal: Deal; show?: string; keep: (q: string) => string; showings: Promise<SellerShowings | null>; tours: Promise<Tour[]> }) {
  const selling = deal.kind === "sell", closed = deal.status === "closed";
  type Step = { label: string; done: boolean; done_at: string | null; checked_at?: string | null };
  type Offer = { label: string | null; price: number | null; status: string; accepted_on: string | null; added_at?: string | null };
  const [updates, docs, steps, offers, seen, toured, form, settings] = await Promise.all([
    dealUpdates(sb, deal.id),
    need(sb.from("deal_documents").select("label,uploaded_at").eq("deal_id", deal.id).eq("visible_to_client", true).eq("status", "ready").order("uploaded_at", { ascending: false })),
    dated<Step>((x) => sb.from("deal_steps").select(`label,done,done_at${x}`).eq("deal_id", deal.id).eq("done", true).order("sort"), "checked_at"),
    dated<Offer>((x) => { const q = sb.from("offers").select(`label,price,status,accepted_on${x}`).eq("deal_id", deal.id); return selling ? q.neq("status", "declined") : q; }, "added_at"),
    showings, tours,
    // Where the database has no questionnaires yet, there's nothing to say about one.
    sb.from("client_forms").select("submitted_at").eq("deal_id", deal.id).eq("kind", selling ? "sell" : "buy").maybeSingle(),
    getMlsSettings(sb),
  ]);
  const w = who(settings);
  const all = historyOf({
    selling, closed, closedOn: deal.closing_on,
    updates: updates.length ? updates : deal.latest_update ? [{ body: deal.latest_update, posted_at: deal.latest_update_at }] : [],
    docs: (docs ?? []) as { label: string; uploaded_at: string }[],
    // The closing has its own line once it's over.
    steps: closed && deal.closing_on ? steps.filter((s) => !CLOSING_STEP.test(s.label)) : steps,
    offers: offers.map((o) => { const home = selling ? null : homeOnOffer(o.label, deal.address); return { ...o, home: home && splitAddress(home)[0] }; }),
    showings: (seen?.past ?? []).map((s) => ({ at: s.at, comment: s.feedback?.comment ?? null })),
    tours: toured.map((t) => ({ at: t.tour_at, home: tourName(t).replace(/^A home/, "a home") })),
    form: form.data ? { kind: selling ? "sell" : "buy", sentAt: form.data.submitted_at as string | null } : null,
  }, w.agent);

  if (!all.length) {
    return (
      <section className="p-card c-empty-sm">
        <span className="c-empty-ic"><Icon d={ICON.clock} size={22} /></span>
        <h2>{HAPPENED.empty}</h2>
        <p className="p-sub">{say(HAPPENED.emptySub, w)}</p>
      </section>
    );
  }
  const has = KINDS.filter((k) => all.some((e) => e.kind === k));
  const on = has.includes(show as Kind) ? (show as Kind) : null;
  const list = on ? all.filter((e) => e.kind === on) : all;
  const href = { docs: keep("/deal?tab=docs"), offers: keep("/deal?tab=offers"), showings: keep("/deal?tab=showings"), tours: keep("/deal?tab=tours") };
  const row = (e: Entry, i: number) => <Row key={`${e.at}${i}`} e={e} tag={say(kindWord(e.kind, "tag", selling), w)} href={e.goes && href[e.goes]} />;
  const days = (entries: Entry[]) => byDay(entries).map((d) => (
    <section key={d.day} className="hp-day" aria-label={postedOn(d.at) ?? undefined}>
      <h2>{postedOn(d.at)}</h2>
      <ul>{d.items.map(row)}</ul>
    </section>
  ));
  // The cut never lands in the middle of a day.
  let cut = Math.min(AT_ONCE, list.length);
  while (cut < list.length && byDay(list.slice(cut - 1, cut + 1)).length === 1) cut++;
  const rest = list.slice(cut);

  return (<>
    {has.length > 1 && (
      <nav className="hp-pick" aria-label="What to show">
        {[null, ...has].map((k) => (
          <Link key={k ?? "all"} href={keep(`/deal?tab=activity${k ? `&show=${k}` : ""}`)} scroll={false} replace className={k === on ? "on" : ""} aria-current={k === on ? "true" : undefined}>{k ? say(kindWord(k, "many", selling), w) : HAPPENED.all}</Link>
        ))}
      </nav>
    )}
    <div className="p-card hp-card">
      {days(list.slice(0, cut))}
      {rest.length > 0 && (
        <details className="hp-more">
          <summary><span>{HAPPENED.older.replace("{n}", String(rest.length))}</span><span className="c-chev"><Icon d={ICON.chevron} size={16} /></span></summary>
          {days(rest)}
        </details>
      )}
    </div>
    <p className="p-fine hp-foot"><a href={`sms:${telOf(w)}?&body=${encodeURIComponent(say(HAPPENED.footBody, w))}`}>{say(HAPPENED.foot, w)}</a></p>
  </>);
}

function Row({ e, tag, href }: { e: Entry; tag: string; href?: string }) {
  const body = (<>
    <span className={`hp-dot is-${e.kind}`} aria-hidden="true" />
    <span className="hp-text">
      <span className="hp-said">{e.text}</span>
      {e.quote && <span className="hp-quote">{e.quote}</span>}
      <span className="hp-meta"><span className={`hp-tag is-${e.kind}`}>{tag}</span>{e.timed && <time dateTime={e.at}>{clock(e.at)}</time>}</span>
    </span>
  </>);
  return <li>{href ? <Link href={href} className="hp-row">{body}<Icon d={ICON.chevron} size={16} /></Link> : <div className="hp-row">{body}</div>}</li>;
}

// The way in, on Home.
export function HappenedCard({ href, selling, closed }: { href: string; selling: boolean; closed: boolean }) {
  return (
    <Link href={href} className="p-card ak-card">
      <span className="c-journey-ic"><Icon d={ICON.clock} /></span>
      <span><b>{HAPPENED.title}</b><span className="p-sub">{happenedSub(selling, closed)}</span></span>
      <span aria-hidden="true" className="ak-card-go">›</span>
    </Link>
  );
}
export const happenedSub = (selling: boolean, closed: boolean) => (closed ? HAPPENED.subClosed.replace("{side}", selling ? "sale" : "purchase") : selling ? HAPPENED.subSell : HAPPENED.subBuy);
