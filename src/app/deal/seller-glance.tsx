import Link from "next/link";
import type { ReachSummary } from "@/lib/reach";
import type { SellerShowings } from "@/lib/showings";
import { GLANCE, listingTiles, marketDays } from "@/lib/glance";

// The seller's live listing at a glance (prototype "home" once the listing is live): online views,
// saves, showings and offers, on Home while the home is on the market. Each number leads to where
// the rest of it is. Showings come in only once this home is one we hear about (showingsInBar), so a
// home nobody is tracking never says it had none. Null when there's only one number to show, so the page stays as it was.
export function SellerGlance({ reach, showings, offers, days, keep }: { reach: ReachSummary | null; showings: SellerShowings | null; offers: { status: string }[]; days: number | null; keep: (q: string) => string }) {
  const tiles = listingTiles({ reach, showings, offers });
  if (!tiles.length) return null;
  const sample = reach?.sample || showings?.sample;
  const href = { views: "#reach", saves: "#reach", showings: keep("/deal?tab=showings"), offers: keep("/deal?tab=offers") };
  return (
    <section className="p-card bg-card" aria-labelledby="sg-h">
      <div className="p-row"><h2 id="sg-h">{GLANCE.title}</h2>{sample && <span className="p-sample">Sample numbers</span>}</div>
      {marketDays(days) && <span className="p-sub sg-days">{marketDays(days)}</span>}
      <div className="bg-grid sg-grid">
        {tiles.map((t) => {
          const to = href[t.key];
          const inner = (<>
            <span className="bg-label">{t.label}</span>
            <b className="bg-num">{t.value.toLocaleString("en-US")}</b>
            <span className={`bg-sub${t.tone ? ` is-${t.tone}` : ""}`}>{t.sub}</span>
          </>);
          return to.startsWith("#") ? <a key={t.key} href={to} className="bg-tile">{inner}</a> : <Link key={t.key} href={to} className="bg-tile">{inner}</Link>;
        })}
      </div>
    </section>
  );
}
