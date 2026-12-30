// Two or three saved homes side by side: the facts, which one leads on each, and how they fit the
// client's own search. Facts only. Nothing here ranks a home or says which to pick. Plain functions,
// checked by scripts/check-compare.mjs.

export type Home = {
  listing_key: string; standard_status: string | null; list_price: number | null; city: string | null; subdivision_name: string | null; postal_code: string | null; unparsed_address: string | null;
  bedrooms_total: number | null; bathrooms_total_integer: number | null; living_area: number | null; lot_size_acres: number | null; year_built: number | null; home_type: string | null; days_on_market: number | null;
};
export type Wish = { minPrice?: number; maxPrice?: number; beds?: number; baths?: number; types?: string[]; minSqft?: number; minLot?: number; minYear?: number };

export const MOST = 3;
export const COMPARE = {
  title: "Compare saved homes",
  sub: "The facts, side by side",
  open: "Compare your {n} saved homes",
  openSub: "Price, size and price per sq ft, side by side",
  pick: "Pick up to 3 of your {n} saved homes",
  pickSub: "Tap a home to add it or take it off. A fourth takes the place of the last one.",
  morePicks: "Show {n} more",
  gone: "{n} of your saved homes sold or left the market, so {it} here.",
  one: "Save one more home to compare",
  none: "Save 2 or 3 homes to compare",
  fewSub: "Tap the heart on any home in your search. Your saved homes line up here, side by side.",
  browse: "Browse homes",
  facts: "A tag like \u201cLowest price\u201d is a fact, not a ranking. You decide which home is right.",
  perSqft: "Price per sq ft is the price divided by the size. It doesn't count the lot, the age or the condition.",
  fits: "Fits your saved search",
  tour: "Tour with {agent}",
  offer: "Your offer",
  notIn: "Not listed",
  seeHome: "See this home",
  take: "Want {agent}'s take?",
  takeSub: "{agent} can walk you through each one.",
  ask: "Ask {agent}",
  askBody: "I'm comparing {homes}. What do you see in each one?",
  sent: "Sent. {agent} will get back to you soon.",
  agentLook: "You're signed in as {agent}. Clients see their own saved homes here.",
} as const;

const TYPE: Record<string, string> = { house: "House", townhouse: "Townhome", condo: "Condo", manufactured: "Manufactured", land: "Lot or land" };
const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const num = (v: number | null) => (v == null || !(Number(v) > 0) ? null : Number(v));

export type Row = { label: string; values: (string | null)[]; tag?: string; lead: boolean[] };

// One row per fact at least one of them has. A tag goes on only when every home has that number and
// they aren't all the same, so a missing number never makes another home look best.
export function factRows(homes: Home[]): Row[] {
  const land = (h: Home) => h.home_type === "land";
  const lead = (v: (number | null)[], low: boolean) => {
    const known = v.filter((x): x is number => x != null), top = low ? Math.min(...known) : Math.max(...known);
    return v.map((x) => known.length === v.length && new Set(known).size > 1 && x === top);
  };
  const row = (label: string, nums: (number | null)[], show: (n: number, h: Home) => string, tag?: string, low = false): Row =>
    ({ label, values: nums.map((n, i) => (n == null ? null : show(n, homes[i]))), ...(tag ? { tag } : {}), lead: tag ? lead(nums, low) : homes.map(() => false) });
  const beds = homes.map((h) => (land(h) ? null : num(h.bedrooms_total))), baths = homes.map((h) => (land(h) ? null : num(h.bathrooms_total_integer)));
  const size = homes.map((h) => (land(h) ? null : num(h.living_area))), price = homes.map((h) => num(h.list_price));
  const perSqft = homes.map((_, i) => (price[i] && size[i] ? Math.round(price[i]! / size[i]!) : null));
  const plain = (label: string, values: (string | null)[]): Row => ({ label, values, lead: homes.map(() => false) });
  return [
    row("List price", price, money, "Lowest price", true),
    row("Bedrooms", beds, String, "Most bedrooms"),
    row("Bathrooms", baths, String, "Most bathrooms"),
    row("Square feet", size, (n) => Math.round(n).toLocaleString("en-US"), "Most space"),
    row("Price per sq ft", perSqft, (n) => `$${n}`, "Lowest per sq ft", true),
    row("Lot", homes.map((h) => num(h.lot_size_acres)), (n) => `${n} ${n === 1 ? "acre" : "acres"}`, "Biggest lot"),
    row("Year built", homes.map((h) => num(h.year_built)), String, "Newest"),
    plain("Home type", homes.map((h) => TYPE[h.home_type ?? ""] ?? null)),
    plain("Time on market", homes.map((h) => (h.standard_status === "Coming Soon" ? "Coming soon" : h.days_on_market == null ? null : h.days_on_market === 0 ? "New today" : `${h.days_on_market} ${h.days_on_market === 1 ? "day" : "days"}`))),
  ].filter((r) => r.values.some((v) => v != null));
}

// How a home measures up to what they asked for in their own saved search. `null` when the listing
// doesn't say, which is not a miss. `places` is the search's area, split the way the search does it.
export function fitOf(h: Home, w: Wish, places: string[]): { label: string; ok: boolean | null }[] {
  const out: { label: string; ok: boolean | null }[] = [], price = num(h.list_price);
  const atLeast = (label: string, want: number | undefined, has: number | null) => { if (want) out.push({ label, ok: num(has) == null ? null : Number(has) >= want }); };
  if (w.minPrice || w.maxPrice) out.push({ label: "Price range", ok: price == null ? null : price >= (w.minPrice ?? 0) && price <= (w.maxPrice ?? Infinity) });
  if (places.length) {
    const where = [h.city, h.subdivision_name, h.unparsed_address, h.postal_code].filter(Boolean).join(" | ").toLowerCase();
    out.push({ label: "Area", ok: where ? places.some((p) => where.includes(p.toLowerCase())) : null });
  }
  atLeast(`${w.beds}+ beds`, w.beds, h.bedrooms_total);
  atLeast(`${w.baths}+ baths`, w.baths, h.bathrooms_total_integer);
  if (w.types?.length) out.push({ label: "Home type", ok: h.home_type ? w.types.includes(h.home_type) : null });
  atLeast(`${w.minSqft?.toLocaleString("en-US")}+ sq ft`, w.minSqft, h.living_area);
  atLeast(`${w.minLot}+ acres`, w.minLot, h.lot_size_acres);
  atLeast(`Built ${w.minYear} or later`, w.minYear, h.year_built);
  return out;
}

// Which homes to line up: the ones the address asks for, as long as they're saved, else the newest three.
export function chosen(saved: string[], asked: string | undefined): string[] {
  const want = [...new Set((asked ?? "").split(","))].filter((k) => saved.includes(k)).slice(0, MOST);
  return want.length >= 2 ? want : saved.slice(0, MOST);
}
// What tapping one of the choices leads to. Null when it can't come off: two is the fewest to compare.
export function afterTap(on: string[], key: string): string[] | null {
  if (on.includes(key)) return on.length > 2 ? on.filter((k) => k !== key) : null;
  return [...on.slice(0, MOST - 1), key];
}
