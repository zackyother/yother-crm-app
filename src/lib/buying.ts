// Plain helpers for a buyer's Tours and Your offers screens (checked by scripts/check-buying.mjs).

const tidy = (s: string) => s.toLowerCase().replace(/[.#]/g, "").replace(/\s*,\s*/g, ",").replace(/\s+/g, " ").trim();

// "12 Main St", "221B N Baker St", "12 Broadway, Athens", "Lot 4 Main St". Not "2 of 3" or "2 offers so far".
const STREET = /^\s*(\d+[a-z]?\s+(?!(of|offers?|beds?|days?|weeks?|homes?)\b)[a-z0-9.'-]+(\s+[a-z]|\s*(,|$))|lot\s+\w)/i;

// An offer's label is the home it's on when it reads like an address ("12 Main St", "Lot 4 Main St").
// Anything else ("Sample family", "Offer 2") is the agent's own note and isn't shown to the buyer.
export const homeOnOffer = (label: string | null, dealAddress: string | null): string | null =>
  [label, dealAddress].find((x): x is string => !!x && STREET.test(x))?.trim() ?? null;

// The home on their list with exactly that address, for its photo. The whole street line has to match
// (106 Birch Falls and 106 Birch Hollow are two homes), and two matches count as none. A home can go by
// two spellings: the one the agent typed and the one on the listing.
export function sameHome<T>(home: string | null, list: T[], namesOf: (t: T) => (string | null | undefined)[]): T | null {
  if (!home) return null;
  const want = tidy(home), street = want.split(",")[0];
  const find = (ok: (name: string) => boolean) => list.filter((t) => namesOf(t).some((n) => !!n && ok(tidy(n))));
  const full = find((n) => n === want);
  if (full.length) return full.length === 1 ? full[0] : null;
  // One of the two was typed without its town.
  const near = find((n) => n.split(",")[0] === street && (!want.includes(",") || !n.includes(",")));
  return near.length === 1 ? near[0] : null;
}

// Tours in the order they matter: what's coming (soonest first), what still needs a time, what's behind them (newest first).
export function sortTours<T extends { tour_at: string | null }>(rows: T[], ahead: (at: string) => boolean) {
  const at = (t: T) => Date.parse(t.tour_at!);
  return {
    next: rows.filter((t) => t.tour_at && ahead(t.tour_at)).sort((a, b) => at(a) - at(b)),
    open: rows.filter((t) => !t.tour_at),
    past: rows.filter((t) => t.tour_at && !ahead(t.tour_at)).sort((a, b) => at(b) - at(a)),
  };
}

// Offers with something still happening first, then the ones that ended.
const RANK: Record<string, number> = { approved: 0, countered: 1, open: 2 };
export function sortOffers<T extends { status: string }>(rows: T[]) {
  return { live: rows.filter((o) => o.status !== "declined").sort((a, b) => (RANK[a.status] ?? 3) - (RANK[b.status] ?? 3)), past: rows.filter((o) => o.status === "declined") };
}

// Tours has a place in a buyer's bottom bar while they're still looking and there's at least one home
// on their list. Under contract the bar goes back to the usual four.
export const toursInBar = (d: { kind: string; status: string; stage: number } | null | undefined, homes: number) =>
  !!d && d.kind === "buy" && d.status === "active" && d.stage < 3 && homes > 0;
