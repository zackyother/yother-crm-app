import Link from "next/link";
import type { supabaseServer } from "@/lib/supabase-server";
import type { Intent, PageKind } from "@/lib/page-kind";
import { seasonOf, todayCentral } from "@/lib/hub";
import { stageHelp, stageNames } from "@/lib/stages";
import { MarketSnapshot } from "./home-hub";
import { Seasonal, ShareZack } from "./hub-client";
import { PlanPicker, ValueAsk } from "./plan-client";
import { HomeArt, Icon, ICON, ZACK_SMS, ZACK_TEL } from "./card-bits";

// The client page for someone with no deal yet: a past client whose closing isn't in the system,
// friends and family (sphere), and prospects. Zack (Dec 23): one page that grows with the person.
// So this is the same dashboard as a deal page, in its "not started" state: the same header,
// the same big card (with the step bar empty), the same tabs. Starting a deal fills the card in,
// and the sample previews below become the real tools.

type SB = Awaited<ReturnType<typeof supabaseServer>>;

export const NO_DEAL_LINES: Record<PageKind, string> = {
  prospect: "Here's how your move will work.",
  past: "Good to see you again.",
  sphere: "Your real estate home base.",
};

export async function NoDealHome({ sb, kind, intent, readOnly, spot = null }: { sb: SB; kind: PageKind; intent: Intent; readOnly?: boolean; spot?: React.ReactNode }) {
  const sideKind = intent === "buy" ? "buy" : "sell";
  const first = intent ? stageNames(sideKind, null)[0] : null;
  const title = intent === "sell" ? "Your home sale" : intent === "buy" ? "Your next home" : "Your next move";
  const sub = intent === "both" ? "Selling and buying, in one plan" : kind === "past" ? "Here whenever it comes" : "Whenever you're ready";
  const market = await MarketSnapshot({ sb, area: "Huntsville", keep: (q) => q });
  const today = todayCentral();

  const plan = (
    <section className="c-hero" aria-label="Your plan">
      <div className={`c-hero-media pl-media${kind === "past" ? " pl-media-low" : ""}`}>
        <HomeArt />
        <div className="c-hero-top"><span className="c-chip">{kind === "past" ? "No rush" : "Getting started"}</span></div>
        <div className="c-hero-cap">
          <h1 className="c-street">{title}</h1>
          <span className="c-town">{sub}</span>
        </div>
      </div>
      <div className="c-hero-body">
        <div className="c-steps pl-steps" role="img" aria-label="Not started yet">
          {Array.from({ length: 6 }, (_, i) => <span key={i} />)}
        </div>
        <div className="c-stage">
          <div><span className="c-kicker">Step 1, when you&rsquo;re ready</span><b>{first ?? "A plan for your move"}</b></div>
        </div>
        <p className="c-help">{first ? stageHelp(sideKind, first) : "Tell Zack what you're thinking. This page then becomes your step-by-step plan, with dates, documents and updates."}</p>
        <PlanPicker start={intent} readOnly={readOnly} />
        <div className="c-quick">
          <a href={ZACK_SMS}><Icon d={ICON.chat} /><span>Text Zack</span></a>
          <a href={ZACK_TEL}><Icon d={ICON.phone} /><span>Call</span></a>
          <Link href="/homes"><Icon d={ICON.search} /><span>Browse homes</span></Link>
        </div>
      </div>
    </section>
  );

  const value = (
    <section className="p-card pl-value" aria-labelledby="pl-value-h">
      <div className="pl-value-top">
        <span className="c-empty-ic"><Icon d={ICON.home} size={22} /></span>
        <div><b id="pl-value-h">What&rsquo;s your home worth?</b><span className="p-sub">Zack looks at recent sales near you and sends a real number, not a website guess. Free, and no pressure to sell.</span></div>
      </div>
      <ValueAsk readOnly={readOnly} />
    </section>
  );

  const ask = (
    <Link href="/answers" className="p-card ak-card">
      <span className="c-journey-ic"><Icon d={ICON.chat} /></span>
      <span><b>Ask Zack anything</b><span className="p-sub">Plain answers about buying, selling and closing</span></span>
      <span aria-hidden="true" className="ak-card-go">›</span>
    </Link>
  );

  const refer = (
    <section className="p-card hub-refer" aria-labelledby="pl-refer-h">
      <b id="pl-refer-h">Know someone who&rsquo;s moving?</b>
      <span>Introduce them to Zack. The best compliment is a friend&rsquo;s name.</span>
      <ShareZack />
      <span className="hub-private"><Icon d={ICON.lock} size={14} /> Your friend gets their own private sign-in. They won&rsquo;t see anything on your dashboard.</span>
    </section>
  );

  const teasers = <Unlocks kind={kind} intent={intent} />;

  return (<>
    {kind !== "past" && plan}
    {spot}
    {kind === "prospect" ? (<>
      {teasers}
      {intent !== "buy" && value}
      {market}
      {ask}
      {refer}
    </>) : kind === "past" ? (<>
      {/* Zack (Dec 23): "I'm not trying to push them in to a move. I want it there but not at top."
          Past clients lead with what helps them now; the next-move card and previews sit lower. */}
      {value}
      {market}
      <Seasonal start={seasonOf(today)} year={Number(today.slice(0, 4))} />
      {ask}
      {plan}
      {teasers}
      {refer}
    </>) : (<>
      {market}
      {teasers}
      {value}
      {ask}
      {refer}
    </>)}
  </>);
}

// Sample previews of the tools a deal unlocks (Zack, Dec 23: "teasers as if they'd get more if
// they were signed on as a client"). Every number here is a labeled sample, never theirs.
function Unlocks({ kind, intent }: { kind: PageKind; intent: Intent }) {
  const selling = intent !== "buy";
  const tiles = [
    ...(selling ? [{ key: "offers", t: "Offers side by side", s: "Every offer with what you'd net" }] : [{ key: "homes", t: "Homes picked for you", s: "Heart the ones you like" }]),
    { key: "docs", t: "Document vault", s: "Every paper, kept for good" },
    ...(selling ? [{ key: "reach", t: "Listing reach", s: "Views and saves each week" }] : [{ key: "dates", t: "Key dates", s: "Inspection to closing" }]),
    { key: "after", t: "After closing", s: "Reminders for your first year" },
  ];
  return (
    <section className="p-card pl-unlock" aria-labelledby="pl-unlock-h">
      <div className="pl-unlock-head">
        <h2 id="pl-unlock-h">{kind === "past" ? "On your next move" : "What unlocks when you start with Zack"}</h2>
        <span className="p-sub">Examples with sample numbers. Your own show up here once you start.</span>
      </div>

      <div className="pl-sample" aria-label="Sample of a step-by-step tracker">
        <span className="pl-tag"><Icon d={ICON.lock} size={12} /> Sample</span>
        <span className="c-kicker">Step 3 of 6</span>
        <b className="pl-sample-stage">Under contract</b>
        <div className="c-steps" aria-hidden="true"><span className="is-done" /><span className="is-done" /><span className="is-now" /><span /><span /><span /></div>
        <div className="pl-sample-next">
          <span className="pl-mini-tile"><span>MAR</span><b>14</b></span>
          <span><b>Inspection</b><span className="p-sub">Up next</span></span>
        </div>
        <span className="p-sub pl-sample-cap">You always know what step you&rsquo;re on and what happens next.</span>
      </div>

      <div className="pl-tiles">
        {tiles.map((x) => (
          <div key={x.key} className="pl-tile">
            <div className="pl-tile-art" aria-hidden="true"><TileArt k={x.key} /></div>
            <b>{x.t}</b>
            <span className="p-sub">{x.s}</span>
            <span className="pl-lock"><Icon d={ICON.lock} size={12} /> Unlocks with a deal</span>
          </div>
        ))}
      </div>

      <a className="p-btn" href={`${ZACK_SMS}?&body=${encodeURIComponent("Hi Zack, I'd like to talk about getting started: ")}`}>Start with Zack</a>
    </section>
  );
}

// Tiny sample drawings for each locked tool. Numbers are made up and marked as samples above.
function TileArt({ k }: { k: string }) {
  if (k === "offers") return (
    <div className="pl-art-offers"><span><i>A</i><b>$312K</b><em>net $289K</em></span><span><i>B</i><b>$305K</b><em>net $286K</em></span></div>
  );
  if (k === "reach") return (
    <div className="pl-art-bars"><span style={{ height: "35%" }} /><span style={{ height: "55%" }} /><span style={{ height: "48%" }} /><span style={{ height: "80%" }} /><span style={{ height: "100%" }} /></div>
  );
  if (k === "homes") return (
    <div className="pl-art-homes"><span>♥</span><span /><span>♥</span></div>
  );
  if (k === "dates") return (
    <div className="pl-art-dates"><span className="pl-mini-tile"><span>MAR</span><b>14</b></span><span className="pl-mini-tile"><span>MAR</span><b>21</b></span><span className="pl-mini-tile is-gold"><span>APR</span><b>02</b></span></div>
  );
  if (k === "after") return (
    <div className="pl-art-list"><span className="on" /><span className="on" /><span /></div>
  );
  return <div className="pl-art-docs"><span /><span /><span /></div>;
}
