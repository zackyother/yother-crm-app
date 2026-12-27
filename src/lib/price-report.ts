// The seller's price report (migration 0038, deals.price_report), for a sale that isn't on the MLS
// yet: the agent's price range, what sold nearby, and up to three prices to choose from. The agent
// types every number. Nothing here is worked out except price minus costs. The wording is in one
// place for the agent to review; {agent} comes from settings (say() in snap-wording.ts).

export type Sold = { place: string; details: string; price: number; on: string };        // on: "2026-11" or ""
export type PriceOption = { price: number; costs: number | null };
export type Report = { low: number; high: number; note: string; sold: Sold[]; options: PriceOption[] };
export type PriceReport = {
  report: (Report & { at: string }) | null;
  pick: { price: number; at: string; set: boolean } | null;
  ask: { at: string } | null;
};
export const MAX_SOLD = 8, MAX_NOTE = 1000;

const rec = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => rec(x) ?? {});

// "$399,000", "399000" and 399000 are the same price. Anything else, "399k" included, is not a price.
export function dollars(v: unknown): number | null {
  const s = typeof v === "number" ? String(v) : str(v).replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(Number(s));
  return n < 1_000_000_000 ? n : null;
}

// Keeps what a report may hold, or null when it isn't one yet. Used on what the console sends and on
// everything read back, so odd data never breaks a client's page.
export function cleanReport(raw: unknown): Report | null {
  const o = rec(raw);
  const low = dollars(o?.low), high = dollars(o?.high);
  if (!o || !low || !high || high < low) return null;
  const options = new Map<number, PriceOption>();
  for (const x of list(o.options)) {
    const price = dollars(x.price), costs = dollars(x.costs);
    if (price && options.size < 3) options.set(price, { price, costs: costs && costs < price ? costs : null });
  }
  if (!options.size) return null;
  const sold = list(o.sold).flatMap((x) => {
    const price = dollars(x.price), place = str(x.place).slice(0, 80);
    return price && place ? [{ place, details: str(x.details).slice(0, 80), price, on: /^20\d\d-(0[1-9]|1[0-2])$/.test(str(x.on)) ? str(x.on) : "" }] : [];
  }).slice(0, MAX_SOLD);
  return { low, high, note: str(o.note).slice(0, MAX_NOTE), sold, options: [...options.values()].sort((a, b) => a.price - b.price) };
}

export function readPriceReport(raw: unknown): PriceReport {
  const o = rec(raw) ?? {}, r = rec(o.report), p = rec(o.pick), a = rec(o.ask);
  const report = cleanReport(r), price = dollars(p?.price);
  return {
    report: report && str(r?.at) ? { ...report, at: str(r?.at) } : null,
    pick: price && str(p?.at) ? { price, at: str(p?.at), set: p?.set === true } : null,
    ask: str(a?.at) ? { at: str(a?.at) } : null,
  };
}

// What's left before any mortgage payoff. Null when the agent hasn't put the costs in.
export const netOf = (o: PriceOption) => (o.costs == null ? null : o.price - o.costs);

// The one selected when the page opens: what they picked, else the middle.
export const firstChoice = (r: PriceReport) => {
  const all = r.report?.options ?? [];
  return all.find((o) => o.price === r.pick?.price) ?? all[Math.floor((all.length - 1) / 2)];
};

// "You and Zack set the price" is done once they picked one and it's the price on the deal.
export const priceIsSet = (r: PriceReport | null, price: number | null) => !!r?.pick && (r.pick.set || r.pick.price === Number(price));

// Low, middle and high as a starting point for the choices. The middle goes to the nearest thousand.
export function threeFrom(low: number | null, high: number | null): number[] {
  if (!low || !high || high < low) return [];
  return [...new Set([low, Math.min(high, Math.max(low, Math.round((low + high) / 2000) * 1000)), high])];
}

export const soldWhen = (on: string) => (on ? `Sold ${new Date(`${on}-15T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", year: "numeric" })}` : "Sold");

export const PRICE = {
  title: "Your price report",
  sub: "Prepared by {agent}",
  range: "Suggested price range",
  sold: "What sold nearby",
  note: "{agent}'s note",
  notAppraisal: "This is {agent}'s opinion of a list price, based on sales nearby. It isn't an appraisal.",
  pick: "Pick your list price",
  pickSub: "The price is your call. {agent} can talk it through with you first.",
  list: "List price",
  costs: "Estimated costs to sell",
  net: "Estimated net",
  netSub: "Before any mortgage payoff",
  noCosts: "{agent} will go over your costs and what you'd take home.",
  estimate: "Estimates only. The exact figures come on your closing statement.",
  send: "Send {price} to {agent}",
  resend: "Change it to {price}",
  sent: "You picked {price}",
  sentBody: "Sent to {agent} {date}. {agent} sets it on your listing next.",
  sentSet: "Sent to {agent} {date}. It's set as your list price.",
  sentMoved: "Sent to {agent} {date}. Your list price is {now} right now.",
  more: "Ask for an updated report",
  moreSub: "If something changed, or you want {agent} to look again",
  asked: "You asked for an updated report",
  askedSub: "Sent to {agent} {date}. The new one shows up here.",
  talkBody: "Hi {agent}, about my price report: ",
  talk: "Talk it over with {agent}",
  back: "Back to my dashboard",
  empty: "Your price report isn't in yet",
  emptySub: "{agent} is looking at what sold near you. The range, those sales and your choice of price show up here.",
  trouble: "That didn't go through. Check your connection and try again, or text {agent} at {phone}.",
  newer: "There's a newer report. Reload the page to see it.",
  card: "Look over your price report",
  cardSub: "{agent}'s price range, what sold nearby, and your choice of list price",
  cardGo: "See my report",
} as const;

// The "i" beside each figure. The full answers are in src/lib/answers.ts.
export const PRICE_TIPS = {
  range: { id: "list-price", label: "Suggested price range", lines: [
    "{agent} looks at homes like yours that sold nearby, what's for sale now and what's under contract, then adjusts for size, condition and updates.",
    "Buyers and appraisers compare homes the same way, so a price grounded in real sales helps your home sell and appraise.",
  ] },
  costs: { id: "selling-costs", label: "Estimated costs to sell", lines: [
    "What usually comes out of the price at closing: the fees in your listing agreement, the closing company's fees and your share of this year's property taxes.",
    "Anything you agree to pay toward the buyer's costs would be on top of this.",
  ] },
  net: { id: "selling-costs", label: "Estimated net", lines: [
    "The list price minus your estimated costs to sell. It changes if the home sells for more or less than the list price.",
    "It's before your mortgage payoff, so subtract what you still owe on the home.",
  ] },
} as const;
