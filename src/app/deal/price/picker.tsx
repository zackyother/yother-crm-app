"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { firstChoice, netOf, PRICE, PRICE_TIPS, type PriceReport } from "@/lib/price-report";
import { say, telOf, type Who } from "@/lib/snap-wording";
import { Icon, ICON } from "../card-bits";
import { InfoTip } from "../info-tip";
import { savePriceReport } from "./actions";

const fmt = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" });
const tip = (t: (typeof PRICE_TIPS)[keyof typeof PRICE_TIPS], who: Who) => <InfoTip label={t.label} title={t.label} lines={t.lines.map((l) => say(l, who))} answerId={t.id} topic="selling" ask={say(PRICE.talkBody, who)} />;

// "Pick your list price": tap a price to see what it could leave them with, then send it. Tapping a
// price sends nothing. They can come back and change it until the home is listed.
export function PricePicker({ deal, seen, r, who, back, readOnly, tip: help, children }: { deal: string; seen: string; r: PriceReport; who: Who; back: string; readOnly: boolean; tip: React.ReactNode; children: React.ReactNode }) {
  const router = useRouter();
  const options = r.report!.options;
  const [price, setPrice] = useState(firstChoice(r)!.price);
  const [busy, setBusy] = useState<"" | "pick" | "more">("");
  const [err, setErr] = useState("");
  const o = options.find((x) => x.price === price) ?? options[0], net = netOf(o);
  const picked = r.pick?.price === o.price;

  async function go(action: "pick" | "more") {
    setBusy(action); setErr("");
    const out = await savePriceReport(deal, action, seen, action === "pick" ? o.price : undefined).catch(() => ({ error: "trouble" as const }));
    setBusy("");
    if ("error" in out) return setErr(out.error === "newer" ? PRICE.newer : say(PRICE.trouble, who));
    router.refresh();
    if (action === "pick") window.scrollTo(0, 0);
  }

  return (<>
    <main className="p-main q-main">
      {children}
      <section className="p-card" aria-labelledby="pr-pick-h">
        <div><span className="pr-head"><h2 id="pr-pick-h">{PRICE.pick}</h2>{help}</span><span className="p-sub">{say(PRICE.pickSub, who)}</span></div>
        <div className="pr-opts" role="group" aria-labelledby="pr-pick-h">
          {options.map((x) => <button key={x.price} type="button" className={`pr-opt${x.price === o.price ? " on" : ""}`} aria-pressed={x.price === o.price} onClick={() => { setPrice(x.price); setErr(""); }}>{fmt(x.price)}</button>)}
        </div>
        <dl className="pr-sum" aria-live="polite">
          <div><dt>{PRICE.list}</dt><dd>{fmt(o.price)}</dd></div>
          {net != null && <div><dt>{PRICE.costs} {tip(PRICE_TIPS.costs, who)}</dt><dd>{fmt(o.costs!)}</dd></div>}
          {net != null && <div className="is-net"><dt><span>{PRICE.net} {tip(PRICE_TIPS.net, who)}</span><span className="p-sub">{PRICE.netSub}</span></dt><dd>{fmt(net)}</dd></div>}
        </dl>
        <span className="p-fine">{net == null ? say(PRICE.noCosts, who) : PRICE.estimate}</span>
      </section>

      {r.ask ? (
        <section className="p-card ld-ok" role="status">
          <span className="c-journey-ic"><Icon d={ICON.clock} /></span>
          <div><b>{PRICE.asked}</b><p className="p-sub">{say(PRICE.askedSub, who, { date: day(r.ask.at) })}</p></div>
        </section>
      ) : (
        <button type="button" className="p-card pr-more" disabled={!!busy || readOnly} onClick={() => go("more")}>
          <span className="c-journey-ic"><Icon d={ICON.chat} /></span>
          <span><b>{busy === "more" ? "One moment…" : PRICE.more}</b><span className="p-sub">{say(PRICE.moreSub, who)}</span></span>
          <Icon d={ICON.chevron} />
        </button>
      )}
    </main>
    <div className="q-foot">
      {err && <p className="q-err" role="alert">{err} <a href={`sms:${telOf(who)}`}>Text {who.agent}</a></p>}
      <div className="p-actions">
        {picked ? <Link className="p-btn" href={back}>{PRICE.back}</Link>
          : <button type="button" className="p-btn" disabled={!!busy || readOnly} onClick={() => go("pick")}>{busy === "pick" ? "One moment…" : say(r.pick ? PRICE.resend : PRICE.send, who, { price: fmt(o.price) })}</button>}
      </div>
    </div>
  </>);
}
