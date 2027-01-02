import Link from "next/link";
import { PRICE, PRICE_TIPS, soldWhen } from "@/lib/price-report";
import { say, telOf } from "@/lib/snap-wording";
import { Icon, ICON } from "../card-bits";
import { AnswerTip } from "../answer-tip";
import { CopyShell } from "../copy-head";
import { InfoTip } from "../info-tip";
import { openPricePage } from "../price-report-data";
import { PricePicker } from "./picker";

export const metadata = { title: "Your price report" };
const fmt = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" });

// A seller's price report (prototype "pricing"): the agent's range, the sales behind it, and the
// price they choose. Every number is one the agent typed in and sent.
export default async function PricePage({ searchParams }: { searchParams: Promise<{ deal?: string; as?: string; theme?: string }> }) {
  const sp = await searchParams;
  const p = await openPricePage(sp);
  const S = (l: string, more?: Record<string, string>) => say(l, p.w, more);
  const r = p.price.report, pick = p.price.pick;
  const talk = `sms:${telOf(p.w)}?&body=${encodeURIComponent(S(PRICE.talkBody))}`;

  if (!r) {
    return (
      <CopyShell p={p} theme={sp.theme} title={PRICE.title} sub={S(PRICE.sub)}>
        <main className="p-main q-main">
          <section className="p-card c-empty-sm">
            <span className="c-empty-ic"><Icon d={ICON.home} size={22} /></span>
            <h2>{PRICE.empty}</h2>
            <p className="p-sub">{S(PRICE.emptySub)}</p>
            <Link className="p-btn pr-wide" href={p.back}>{PRICE.back}</Link>
          </section>
        </main>
      </CopyShell>
    );
  }
  const now = p.deal.price;
  return (
    <CopyShell p={p} theme={sp.theme} title={PRICE.title} sub={`${S(PRICE.sub)} · ${day(r.at)}`}>
      <PricePicker key={`${r.at}${pick?.at ?? ""}`} deal={p.deal.id} seen={r.at} r={p.price} who={p.w} back={p.back} readOnly={p.agent} tip={<AnswerTip id="pick-a-price" agent={p.w.agent} />}>
        {pick && (
          <section className="p-card ld-ok" role="status">
            <span className="q-done-ic"><Icon d={ICON.check} size={24} /></span>
            <div><h2>{S(PRICE.sent, { price: fmt(pick.price) })}</h2>
              <p className="p-sub">{S(now === pick.price ? PRICE.sentSet : pick.set && now ? PRICE.sentMoved : PRICE.sentBody, { date: day(pick.at), now: fmt(now ?? 0) })}</p></div>
          </section>
        )}
        <section className="p-card" aria-labelledby="pr-h">
          <div className="pr-top">
            <span className="pr-lab"><h2 id="pr-h">{PRICE.range}</h2><InfoTip label={PRICE_TIPS.range.label} title={PRICE_TIPS.range.label} lines={PRICE_TIPS.range.lines.map((l) => S(l))} answerId={PRICE_TIPS.range.id} topic="selling" ask={S(PRICE.talkBody)} /></span>
            <b className="pr-range">{r.low === r.high ? fmt(r.low) : <><span>{fmt(r.low)}</span> to <span>{fmt(r.high)}</span></>}</b>
          </div>
          {r.sold.length > 0 && (<>
            <h3 className="pr-h3">{PRICE.sold}</h3>
            <ul className="pr-sold">
              {r.sold.map((s, i) => <li key={i}><span><b>{s.place}</b><span className="p-sub">{[soldWhen(s.on), s.details].filter(Boolean).join(" · ")}</span></span><b className="pr-amt">{fmt(s.price)}</b></li>)}
            </ul>
          </>)}
          {r.note && <p className="pr-note"><span className="c-kicker">{S(PRICE.note)}</span>{r.note}</p>}
          <span className="p-fine">{S(PRICE.notAppraisal)}</span>
          <a className="p-btn2 pr-wide" href={talk}>{S(PRICE.talk)}</a>
        </section>
      </PricePicker>
    </CopyShell>
  );
}
