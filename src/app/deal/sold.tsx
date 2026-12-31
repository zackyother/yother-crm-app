import Link from "next/link";
import { findAnswer, forAgent } from "@/lib/answers";
import { todayCentral } from "@/lib/hub";
import { getMlsSettings } from "@/lib/mls";
import { say, telOf, who as whoIs, type Who } from "@/lib/snap-wording";
import { closingStatement, justClosed, movingFor, niceDay, readAddress, SOLD, stillMoving, wrapWords } from "@/lib/sold";
import { need, type supabaseServer } from "@/lib/supabase-server";
import { postedOn, WIRE } from "@/lib/updates";
import { Icon, ICON, splitAddress } from "./card-bits";
import { ShareZack } from "./hub-client";
import { InfoTip } from "./info-tip";
import { AddressCard, MovingList } from "./sold-client";
import "./sold.css";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
type Deal = { id: string; status: string; address: string | null; closing_on: string | null; is_land?: boolean | null };
type Doc = { id: string; label: string };
type Offer = { status: string; price: number | null; closing_agent: string | null };

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
function tip(id: string, label: string, who: Who, topic: "selling" | "closing" = "selling") {
  const a = findAnswer(id);
  return a && <InfoTip label={label} title={forAgent(a.q, who.agent)} lines={(a.short ?? a.a).map((l) => forAgent(l, who.agent))} answerId={id} topic={topic} ask={`Hi ${who.agent}, a question about ${label.toLowerCase()}: `} />;
}

// The seller's wrap-up (prototype "Sold!"). Before closing it's a look ahead with the moving checklist
// already working. No net or proceeds figure: the real one is on the closing statement, and an estimate
// next to the word "Sold" would read like a promise.
export async function Sold({ sb, deal, docs, offers, contactId, readOnly, keep }: { sb: SB; deal: Deal; docs: Promise<Doc[]>; offers: Promise<Offer[]>; contactId: string | null; readOnly: boolean; keep: (q: string) => string }) {
  const closed = deal.status === "closed", land = !!deal.is_land, today = todayCentral(), street = splitAddress(deal.address)[0];
  const [papers, offerRows, settings, lines] = await Promise.all([
    docs, offers, getMlsSettings(sb),
    contactId && !land ? need(sb.from("home_questions").select("body,created_at").eq("contact_id", contactId).like("body", "Sent you their new address%").order("created_at", { ascending: false }).limit(10)) : null,
  ]);
  const who = whoIs(settings), taken = offerRows.find((o) => o.status === "approved");
  const closer = taken?.closing_agent ?? null, W = (line: string) => say(wrapWords(line, closer), who);
  const statement = closed ? closingStatement<Doc>(papers) : null, fresh = !closed || justClosed(deal.closing_on, today);
  const moving = !closed || stillMoving(deal.closing_on, today);
  const ahead = !closed && deal.closing_on && deal.closing_on >= today ? deal.closing_on : null;
  const sent = ((lines ?? []) as { body: string; created_at: string }[]).map((l) => ({ a: readAddress(l.body, street), on: l.created_at })).find((l) => l.a);
  const wire = findAnswer(WIRE.answer);

  const steps = [
    { text: closed ? SOLD.signed : SOLD.sign, sub: closed ? (deal.closing_on ? niceDay(deal.closing_on, today) : null) : ahead ? niceDay(ahead, today) : W(SOLD.signSub), done: closed },
    { text: W(SOLD.paid), sub: SOLD.paidSub, tip: tip("proceeds", "Your proceeds", who) },
    { text: SOLD.deed, sub: W(SOLD.deedSub) },
    { text: SOLD.filed, sub: statement ? SOLD.filedIn : W(SOLD.filedSub), tip: closed ? null : tip("closing-statement", "Your closing statement", who), done: !!statement },
  ];

  return (<>
    <section className={`sw-top${closed ? "" : " is-soon"}`} aria-labelledby="sw-h">
      <span className="sw-badge">{closed ? SOLD.badge : SOLD.badgeSoon}</span>
      <h2 id="sw-h">{closed ? (land ? SOLD.helloLand : SOLD.hello) : land ? SOLD.helloSoonLand : SOLD.helloSoon}</h2>
      <p>{closed ? <>
        <b>{street}</b>
        <span>{[deal.closing_on && SOLD.closed.replace("{date}", niceDay(deal.closing_on, today)), closer].filter(Boolean).join(" · ")}</span>
        {taken?.price != null && <span>{SOLD.accepted.replace("{price}", () => money(Number(taken.price)))}</span>}
      </> : land ? SOLD.soonLand : SOLD.soon}</p>
    </section>

    {fresh && (
      <section className="p-card" aria-labelledby="sw-after-h">
        <h2 id="sw-after-h">{SOLD.after}</h2>
        <ol className="lp-list sw-steps">
          {steps.map((s) => (
            <li key={s.text} className={s.done ? "is-done" : ""}>
              <span className="lp-dot" aria-hidden="true">{s.done && <Icon d={ICON.check} size={12} />}</span>
              <span className="lp-text"><span>{s.text}{s.done && <span className="sw-sr"> (done)</span>}</span>{s.sub && <span className="p-sub">{s.sub}</span>}</span>
              {s.tip}
            </li>
          ))}
        </ol>
        {closed && <span className="p-fine">{W(SOLD.cantSee)}</span>}
      </section>
    )}

    {closed && (
      <section className="p-card" aria-labelledby="sw-st-h">
        <span className="sw-h"><h2 id="sw-st-h">{SOLD.statement}</h2>{tip("closing-statement", "Your closing statement", who)}</span>
        {statement ? (<>
          <p className="p-sub sw-lead">{SOLD.statementIn}</p>
          <a className="p-btn2 sw-go" href={`/api/documents/${statement.id}`} target="_blank" rel="noopener noreferrer">{SOLD.statementGo}</a>
        </>) : (<>
          <p className="p-sub sw-lead"><b>{SOLD.statementNot}.</b> {W(SOLD.statementNotSub)}</p>
          <a className="p-btn2 sw-go" href={`sms:${telOf(who)}?&body=${encodeURIComponent(say(SOLD.statementAskBody, who))}`}>{say(SOLD.statementAsk, who)}</a>
        </>)}
      </section>
    )}

    {fresh && (
      <section className="p-card u-wire" aria-labelledby="sw-wire-h">
        <span className="u-wire-ic"><Icon d={ICON.shield} size={20} /></span>
        <div>
          <span className="u-wire-h"><h2 id="sw-wire-h">{SOLD.wire}</h2>{wire && tip(wire.id, WIRE.tip, who, "closing")}</span>
          <p>{W(SOLD.wireBody)}</p>
        </div>
      </section>
    )}

    {moving && <section className="p-card" aria-labelledby="sw-move-h">
      <MovingList dealId={deal.id} title={land ? SOLD.movingLand : SOLD.moving} items={movingFor(land).map((m) => ({ id: m.id, text: m.text, tip: m.tip ? tip(m.tip, m.id === "mail" ? "Mail and utilities" : "Escrow money", who) : null }))} />
      <Link className="p-btn2 sw-go" href="/answers?topic=selling">{SOLD.more}</Link>
    </section>}

    {!land && contactId && (moving || sent) && <AddressCard dealId={deal.id} who={who} readOnly={readOnly} sent={sent?.a ? { ...sent.a, on: postedOn(sent.on)!.replace(/^(Today|Yesterday)$/, (x) => x.toLowerCase()) } : null} />}

    {closed && (<>
      <section className="sw-life" aria-labelledby="sw-life-h">
        <span className="sw-eyebrow">{SOLD.life}</span>
        <h2 id="sw-life-h">{SOLD.lifeHead}</h2>
        <p>{SOLD.lifeSub}</p>
        <Link className="p-btn2" href="/answers">{say(SOLD.ask, who)}</Link>
        <a className="p-btn2" href={`sms:${telOf(who)}?&body=${encodeURIComponent(say(SOLD.nextBody, who))}`}>{say(SOLD.next, who)}</a>
        <ShareZack />
      </section>
      <section className="p-card sw-file" aria-labelledby="sw-file-h">
        <h2 id="sw-file-h">{SOLD.file}</h2>
        <Link href={keep("/deal?tab=docs")}><Icon d={ICON.folder} /><span>{SOLD.docs}{papers.length ? ` · ${papers.length}` : ""}</span><Icon d={ICON.chevron} size={16} /></Link>
        <Link href={keep("/deal?tab=activity")}><Icon d={ICON.clock} /><span>{SOLD.story}</span><Icon d={ICON.chevron} size={16} /></Link>
      </section>
    </>)}
    <p className="p-fine sw-foot">{settings.agent_name} · Brokered by {settings.brokerage_name}</p>
  </>);
}

// The way in, on Home: green and near the top for the first weeks, a plain row before closing and later on.
export function SoldCard({ href, closed, closedOn, land }: { href: string; closed: boolean; closedOn: string | null; land: boolean }) {
  const today = todayCentral(), fresh = closed && justClosed(closedOn, today);
  return (
    <Link href={href} className={`p-card ak-card${fresh ? " sw-card" : ""}`}>
      <span className="c-journey-ic"><Icon d={closed ? ICON.check : ICON.home} /></span>
      <span><b>{fresh ? SOLD.card : closed ? SOLD.cardLater : SOLD.cardSoon}</b><span className="p-sub">{closed ? (!stillMoving(closedOn, today) ? SOLD.cardLaterSub : land ? SOLD.cardSubLand : SOLD.cardSub) : land ? SOLD.cardSoonSubLand : SOLD.cardSoonSub}</span></span>
      <span aria-hidden="true" className="ak-card-go">›</span>
    </Link>
  );
}
