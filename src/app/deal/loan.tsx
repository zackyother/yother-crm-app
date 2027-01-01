import Link from "next/link";
import { findAnswer, forAgent } from "@/lib/answers";
import { LOAN, LOAN_STEPS } from "@/lib/loan";
import { getMlsSettings } from "@/lib/mls";
import { say, telOf, who as whoIs, type Who } from "@/lib/snap-wording";
import type { supabaseServer } from "@/lib/supabase-server";
import { Icon, ICON } from "./card-bits";
import { formState } from "./form-card";
import { InfoTip } from "./info-tip";
import { NextRow } from "./stage-cards";
import { clientVendors } from "./vendors";
import "./loan.css";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
const BANK = "M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18";

function tip(t: { id: string; label: string }, who: Who) {
  const a = findAnswer(t.id);
  return a && <InfoTip label={t.label} title={forAgent(a.q, who.agent)} lines={(a.short ?? a.a).map((l) => forAgent(l, who.agent))} answerId={a.id} topic="buying" name={forAgent(a.q, who.agent)} fine="General information, not advice. Your lender has the final word on your loan." ask={`Hi ${who.agent}, a question about getting pre-approved: `} />;
}

// Getting pre-approved (prototype "Get pre-approved"). Someone who told us they already have a letter sees
// that part first.
export async function Loan({ sb, deal, keep }: { sb: SB; deal: { id: string }; keep: (q: string) => string }) {
  const [settings, vendors, form] = await Promise.all([getMlsSettings(sb), clientVendors(sb, deal.id), formState(sb, deal.id, "buy")]);
  const who = whoIs(settings), first = form?.pre === "Yes", lenders = vendors.some((v) => v.category === "Lender");
  const have = (
    <section className="p-card" aria-labelledby="ln-have-h">
      <h2 id="ln-have-h">{LOAN.have}</h2>
      <p className="p-sub ln-lead">{say(LOAN.haveSub, who)} {LOAN.keepOut}</p>
      <a className="p-btn ln-go" href={`sms:${telOf(who)}?&body=${encodeURIComponent(say(LOAN.haveBody, who))}`}>{say(LOAN.haveGo, who)}</a>
    </section>
  );
  return (<>
    {first && have}
    <section className="p-card" aria-labelledby="ln-h">
      <h2 id="ln-h">{LOAN.steps}</h2>
      <ol className="ln-steps">
        {LOAN_STEPS.map((s, i) => (
          <li key={s.text}>
            <span className="c-num" aria-hidden="true">{i + 1}</span>
            <span className="ln-text"><b>{say(s.text, who)}</b><span className="p-sub">{s.sub}</span></span>
            {s.tip && tip(s.tip, who)}
          </li>
        ))}
      </ol>
      <p className="p-note"><Icon d={ICON.lock} size={16} /> <span>{say(LOAN.kept, who)}</span></p>
    </section>
    {lenders && (
      <Link href={keep("/deal?tab=vendors")} className="p-card ak-card">
        <span className="c-journey-ic"><Icon d={BANK} /></span>
        <span><b>{say(LOAN.lenders, who)}</b><span className="p-sub">{LOAN.lendersSub}</span></span>
        <span aria-hidden="true" className="ak-card-go">›</span>
      </Link>
    )}
    {!first && have}
    <p className="p-sub ln-cash">{say(LOAN.cash, who)}</p>
    <Link className="p-btn2 ln-go" href="/answers?topic=buying">{LOAN.more}</Link>
    <p className="p-fine ln-foot">{settings.agent_name} · Brokered by {settings.brokerage_name}</p>
  </>);
}

// The way in, on Home. The wish list keeps the one filled button while it waits, and this is the row under it.
export function LoanCard({ kind, who, href, quiet }: { kind: "steps" | "have"; who: Who; href: string; quiet: boolean }) {
  if (kind === "have") return <NextRow icon={BANK} title={LOAN.cardHave} sub={say(LOAN.cardHaveSub, who)} href={href} />;
  if (quiet) return <NextRow icon={BANK} title={LOAN.card} sub={LOAN.cardSub} href={href} />;
  return (
    <section className="p-card fc-card" aria-labelledby="lc-h">
      <div className="fc-top">
        <span className="c-journey-ic"><Icon d={BANK} /></span>
        <div><span className="c-kicker">Your next step</span><h2 id="lc-h">{LOAN.card}</h2><span className="p-sub">{LOAN.cardSub}</span></div>
      </div>
      <Link className="p-btn fc-go" href={href}>{LOAN.cardGo}</Link>
    </section>
  );
}
