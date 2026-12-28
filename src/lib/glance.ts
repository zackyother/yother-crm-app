// A seller's live listing at a glance: the four numbers on Home while the home is on the market
// (prototype "home", live listing). Plain functions, so they can be checked without a database.
// A number we don't have is left out. It never reads as zero.
import type { ReachSummary } from "./reach";

export const GLANCE = {
  title: "Your listing at a glance",
  views: "Online views", saves: "Saves", showings: "Showings", offers: "Offers",
  thisWeek: "this week", same: "About the same as last week",
  up: "Up {n}% from last week", down: "Down {n}% from last week",
  coming: "{n} coming up", noneBooked: "None booked right now", noShowings: "None booked yet",
  noOffers: "You'll see each one here", offer: "Look it over", offers2: "Compare them", countered: "Countered", accepted: "You said yes to one",
  days: "{n} days on market", day: "1 day on market", today: "New today",
};
export type Tile = { key: "views" | "saves" | "showings" | "offers"; label: string; value: number; sub: string; tone: "" | "ok" | "go" };
type Showings = { past: unknown[]; next: unknown[] };

const fill = (line: string, n: number) => line.replace("{n}", n.toLocaleString("en-US"));

export function listingTiles({ reach, showings, offers }: { reach: ReachSummary | null; showings: Showings | null; offers: { status: string }[] }): Tile[] {
  const tiles: Tile[] = [];
  if (reach) {
    const c = reach.change;
    tiles.push({
      key: "views", label: GLANCE.views, value: reach.total.views,
      sub: c == null ? `${reach.week.views.toLocaleString("en-US")} ${GLANCE.thisWeek}` : Math.abs(c) < 3 ? GLANCE.same : fill(c > 0 ? GLANCE.up : GLANCE.down, Math.abs(c)),
      tone: c != null && c >= 3 ? "ok" : "",
    });
    // Not every site reports saves, so none at all means we weren't told.
    if (reach.total.saves > 0) tiles.push({ key: "saves", label: GLANCE.saves, value: reach.total.saves, sub: `${reach.week.saves.toLocaleString("en-US")} ${GLANCE.thisWeek}`, tone: "" });
  }
  if (showings) {
    const { past, next } = showings;
    tiles.push({ key: "showings", label: GLANCE.showings, value: past.length, sub: next.length ? fill(GLANCE.coming, next.length) : past.length ? GLANCE.noneBooked : GLANCE.noShowings, tone: "" });
  }
  const live = offers.filter((o) => o.status !== "declined"), open = live.filter((o) => o.status === "open").length;
  tiles.push({
    key: "offers", label: GLANCE.offers, value: live.length,
    sub: !live.length ? GLANCE.noOffers : live.some((o) => o.status === "approved") ? GLANCE.accepted : !open ? GLANCE.countered : live.length > 1 ? GLANCE.offers2 : GLANCE.offer,
    tone: open && !live.some((o) => o.status === "approved") ? "go" : "",
  });
  // One number alone isn't a glance: the Offers tab already says it.
  return tiles.length > 1 ? tiles : [];
}

export const marketDays = (n: number | null) => (n == null ? null : n <= 0 ? GLANCE.today : n === 1 ? GLANCE.day : fill(GLANCE.days, n));
