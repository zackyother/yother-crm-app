import type { Criteria, ListingCard, Pin } from "@/lib/mls";

// The search as they left it. Going Back shows the page exactly as it was first sent (old filters, old
// hearts, first page only), so the search screen puts its real state here and picks it up again. Lives
// as long as the tab; a fresh visit reads the address bar and their account instead.
export type Picks = Record<string, "like" | "pass">;
export type Kept = { c: Criteria; view: "list" | "map"; homes: ListingCard[]; total: number; pins: Pin[]; picks: Picks; url: string };
const kept = new Map<string, Kept>();
let last: string | null = null;

export const recall = (visit: string) => (typeof window === "undefined" ? undefined : kept.get(visit));
export function keep(visit: string, s: Kept) {
  kept.delete(visit); kept.set(visit, s); last = visit;
  if (kept.size > 5) kept.delete(kept.keys().next().value!);
}
// Where "‹ Search" on a home's page goes: the search they came from.
export const lastSearch = () => (last && kept.get(last)?.url) || "/homes";

// A heart or "Not for me" on a home's own page, so the search behind it agrees.
export function notePick(key: string, r: "like" | "pass" | null) {
  for (const [visit, s] of kept) {
    const picks = { ...s.picks }; if (r) picks[key] = r; else delete picks[key];
    const gone = r === "pass" && !s.c.picks && s.homes.some((h) => h.listing_key === key);
    kept.set(visit, { ...s, picks, homes: gone ? s.homes.filter((h) => h.listing_key !== key) : s.homes, total: s.total - (gone ? 1 : 0) });
  }
}
