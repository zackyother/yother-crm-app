import type { Criteria } from "@/lib/mls";

// The two questionnaires clients fill in on their page (prototype "intake" and "bintake").
// One list drives the client's screens, the checks on what gets saved, and what Zack reads in the
// console, so the three never disagree. Saved in client_forms, one per deal.
//
// Changed from the prototype on purpose:
//  - The buyer list doesn't ask who's moving in, and asks for home features rather than
//    accessibility needs. Family status and disability are protected under fair housing law.
//  - Land skips the house questions, and follow-ups only show when they apply.

export type FormKind = "sell" | "buy";
export type AppAnswer = { age: string; stays: boolean };
export type Answer = string | string[] | AppAnswer;
export type Answers = Record<string, Answer>;
export type Field = {
  k: string; l: string;
  type: "text" | "num" | "date" | "area" | "sel" | "seg" | "chips" | "app";
  o?: string[]; req?: boolean; half?: boolean; ph?: string;
  tip?: Tip;
  when?: (a: Answers) => boolean;             // only asked when this is true
};
export type Tip = { id: string; topic: string };   // answer in src/lib/answers.ts behind the "i"
export type Step = { t: string; d: string; f: Field[]; tip?: Tip; when?: (a: Answers) => boolean };

const YN = ["Yes", "No", "Not sure"];
const AGE = ["Under 2 yrs", "2–5 yrs", "6–10 yrs", "11–15 yrs", "15+ yrs", "Not sure"];
const UPDATED = ["Original", "Within 5 yrs", "6–10 yrs", "10+ yrs"];
export const APP_AGES = [...AGE, "None"];

const land = (a: Answers) => a.ptype === "Land";
const house = (a: Answers) => !land(a);
const CONDITION = ["c_roof", "c_water", "c_found", "c_term", "c_bond", "c_mold", "c_flood", "c_ins", "c_sys", "c_lease", "c_ease"];

export const SELL_STEPS: Step[] = [
  { t: "Your property", d: "Where is it, and what kind is it?", f: [
    { k: "addr", l: "Street address", type: "text", req: true, ph: "e.g. 412 Oak Hollow Dr" },
    { k: "city", l: "City", type: "text", req: true, ph: "Madison" },
    { k: "zip", l: "ZIP code", type: "text", req: true, ph: "35758", half: true },
    { k: "county", l: "County", type: "sel", o: ["Madison", "Limestone", "Morgan", "Marshall", "Jackson", "Other"], half: true },
    { k: "sub", l: "Subdivision or neighborhood", type: "text", ph: "Optional" },
    { k: "ptype", l: "Property type", type: "seg", req: true, o: ["Single-family", "Townhome", "Condo", "Manufactured", "Land"] },
    { k: "acres", l: "Lot size (acres)", type: "text", half: true, when: land },
  ] },
  { t: "You and your timing", d: "Helps Zack plan your launch and closing.", f: [
    { k: "yr", l: "What year did you buy it?", type: "num", ph: "e.g. 2016", half: true },
    { k: "occ", l: "How is it used today?", type: "seg", o: ["I live here", "Rental / tenant", "Vacant", "Inherited"], when: house },
    { k: "owners", l: "Is everyone on the deed able to sign?", type: "seg", o: YN },
    { k: "mort", l: "Is there a mortgage or loan on it?", type: "seg", o: ["Yes", "No"] },
    { k: "buy", l: "Do you also need to buy a home?", type: "seg", o: ["Yes", "No", "Maybe"] },
    { k: "when", l: "Ideal closing or move-out date", type: "date" },
    { k: "why", l: "What's prompting the move? (optional)", type: "area", ph: "Job relocation, more space, downsizing…" },
  ] },
  { t: "Home details", d: "The basics that go on your MLS listing.", when: house, f: [
    { k: "beds", l: "Bedrooms", type: "num", req: true, half: true }, { k: "fb", l: "Full baths", type: "num", req: true, half: true },
    { k: "hb", l: "Half baths", type: "num", half: true }, { k: "sf", l: "Heated sq ft", type: "num", half: true },
    { k: "built", l: "Year built", type: "num", req: true, half: true }, { k: "acres", l: "Lot size (acres)", type: "text", half: true },
    { k: "stories", l: "Stories", type: "seg", o: ["1", "1.5", "2", "3+"] },
    { k: "found", l: "Foundation", type: "seg", o: ["Slab", "Crawl space", "Basement", "Not sure"] },
    { k: "garage", l: "Garage", type: "seg", o: ["None", "Carport", "1-car", "2-car", "3+ car"] },
    { k: "feat", l: "Features", type: "chips", o: ["Fenced yard", "Pool", "Deck / patio", "Fireplace", "Bonus room", "Office", "Primary on main", "Workshop / shed", "Sprinklers", "Solar panels"] },
  ] },
  { t: "Systems and their ages", d: "Buyers and inspectors always ask. Your best guess is fine.", when: house, f: [
    { k: "roof", l: "Roof age", type: "sel", o: AGE, half: true }, { k: "rmat", l: "Roof type", type: "sel", o: ["Shingle", "Metal", "Tile", "Other"], half: true },
    { k: "hvac", l: "HVAC age", type: "sel", o: AGE, half: true }, { k: "hvt", l: "Heating type", type: "sel", o: ["Heat pump", "Gas furnace", "Electric furnace", "Other"], half: true },
    { k: "wh", l: "Water heater age", type: "sel", o: AGE, half: true }, { k: "wht", l: "Water heater type", type: "sel", o: ["Gas tank", "Electric tank", "Tankless", "Not sure"], half: true },
    { k: "win", l: "Windows age", type: "sel", o: AGE, half: true }, { k: "panel", l: "Electrical panel", type: "sel", o: ["100 amp", "150 amp", "200 amp", "Not sure"], half: true },
    { k: "sewer", l: "Sewer", type: "seg", o: ["Public sewer", "Septic", "Not sure"] },
    { k: "water", l: "Water", type: "seg", o: ["Public water", "Well", "Not sure"] },
    { k: "gas", l: "Natural gas at the home?", type: "seg", o: YN },
  ] },
  { t: "Appliances", d: "How old is each one, and does it stay with the home?", when: house, f: [
    { k: "ap_fr", l: "Refrigerator", type: "app" }, { k: "ap_rg", l: "Range / oven", type: "app" }, { k: "ap_dw", l: "Dishwasher", type: "app" },
    { k: "ap_mw", l: "Microwave", type: "app" }, { k: "ap_wa", l: "Washer", type: "app" }, { k: "ap_dr", l: "Dryer", type: "app" },
  ] },
  { t: "Updates and improvements", d: "What you've done to the home helps it stand out.", when: house, f: [
    { k: "kit", l: "Kitchen last updated", type: "sel", o: UPDATED, half: true }, { k: "bath", l: "Baths last updated", type: "sel", o: UPDATED, half: true },
    { k: "floor", l: "Flooring last updated", type: "sel", o: UPDATED, half: true }, { k: "paint", l: "Interior paint", type: "sel", o: ["Within 2 yrs", "3–5 yrs", "5+ yrs"], half: true },
    { k: "adds", l: "Any additions, finished spaces or renovations?", type: "seg", o: ["Yes", "No"] },
    { k: "permit", l: "Were permits pulled for that work?", type: "seg", o: YN, tip: { id: "permits", topic: "selling" }, when: (a) => a.adds === "Yes" },
    { k: "upd", l: "List your biggest updates", type: "area", ph: "New roof 2022, HVAC 2020, LVP flooring 2023…" },
  ] },
  { t: "Condition and known issues", d: "Honest answers protect you. Zack reviews every answer with you.", tip: { id: "seller-disclosure", topic: "selling" }, f: [
    { k: "c_roof", l: "Any roof leaks, past or present?", type: "seg", o: YN, when: house },
    { k: "c_water", l: "Water or moisture in the crawl space, basement or garage?", type: "seg", o: YN, when: house },
    { k: "c_found", l: "Foundation cracks or settling?", type: "seg", o: YN, when: house },
    { k: "c_term", l: "Termite damage or treatment history?", type: "seg", o: YN, when: house },
    { k: "c_bond", l: "Is there an active termite bond?", type: "seg", o: YN, tip: { id: "termite-bond", topic: "selling" }, when: house },
    { k: "c_mold", l: "Any mold issues?", type: "seg", o: YN, when: house },
    { k: "c_flood", l: "Is it in a flood zone, or has it flooded?", type: "seg", o: YN, tip: { id: "flood-zone", topic: "selling" } },
    { k: "c_ins", l: "Any insurance claims on the home?", type: "seg", o: YN, when: house },
    { k: "c_sys", l: "Any problems with plumbing, electrical or HVAC?", type: "seg", o: YN, when: house },
    { k: "c_lease", l: "Any leased equipment (solar, alarm, water softener)?", type: "seg", o: YN, tip: { id: "leased-equipment", topic: "selling" }, when: house },
    { k: "c_ease", l: "Easements, shared driveways or boundary disputes you know of?", type: "seg", o: YN, tip: { id: "easements", topic: "selling" } },
    { k: "c_more", l: "Tell Zack about any \"Yes\" answers", type: "area", ph: "Year, what happened, what was fixed…", when: (a) => CONDITION.some((k) => a[k] === "Yes") },
  ] },
  { t: "HOA and costs", d: "Buyers and lenders need these.", f: [
    { k: "hoa", l: "Part of an HOA?", type: "seg", o: ["Yes", "No"] },
    { k: "dues", l: "HOA dues", type: "text", ph: "$ per year", half: true, when: (a) => a.hoa === "Yes" }, { k: "hoac", l: "HOA contact or company", type: "text", half: true, when: (a) => a.hoa === "Yes" },
    { k: "assess", l: "Any special assessments coming up?", type: "seg", o: YN, when: (a) => a.hoa === "Yes" },
    { k: "tax", l: "Yearly property taxes", type: "text", ph: "$ (about)", half: true }, { k: "util", l: "Monthly utilities", type: "text", ph: "$ (average)", half: true, when: house },
  ] },
  { t: "Showings and what stays", d: "Last step. Almost done!", f: [
    { k: "pets", l: "Pets in the home during showings?", type: "seg", o: ["Yes", "No"], when: house },
    { k: "times", l: "Best showing times", type: "chips", o: ["Weekday mornings", "Weekday afternoons", "Evenings", "Weekends", "Anytime with notice"] },
    { k: "stays", l: "What stays with the home?", type: "chips", o: ["TV mounts", "Curtains / blinds", "Ceiling fans", "Shelving", "Playset", "Generator", "Outdoor furniture"], when: house },
    { k: "goes", l: "Anything that does NOT stay?", type: "text", ph: "e.g. dining room chandelier", when: house },
    { k: "love", l: "What do you love most about it?", type: "area", ph: "This helps Zack write the listing" },
  ] },
];

export const BUY_STEPS: Step[] = [
  { t: "About you", d: "So Zack knows where you're starting from.", f: [
    { k: "first", l: "Is this your first home?", type: "seg", o: ["Yes", "No"] },
    { k: "now", l: "Where do you live now?", type: "seg", o: ["Renting", "I own a home", "With family", "Other"] },
    { k: "sell", l: "Do you need to sell a home first?", type: "seg", o: ["Yes", "No", "Maybe"] },
    { k: "lease", l: "Lease end or ideal move-in date", type: "date" },
    { k: "vet", l: "Are you a veteran or active military?", type: "seg", o: ["Yes", "No"] },
  ] },
  { t: "Budget and financing", d: "Your budget shapes your search.", f: [
    { k: "min", l: "Price from", type: "text", ph: "$", half: true }, { k: "max", l: "Price up to", type: "text", ph: "$", half: true, req: true },
    { k: "pre", l: "Are you pre-approved?", type: "seg", o: ["Yes", "Not yet", "Paying cash"], tip: { id: "pre-approval", topic: "buying" } },
    { k: "loan", l: "Loan type", type: "seg", o: ["Conventional", "FHA", "VA", "USDA", "Not sure"], when: (a) => a.pre !== "Paying cash" },
    { k: "down", l: "Planned down payment", type: "text", ph: "$ or %", half: true, tip: { id: "down-payment", topic: "buying" }, when: (a) => a.pre !== "Paying cash" },
    { k: "pmt", l: "Monthly payment", type: "text", ph: "$ comfortable", half: true, when: (a) => a.pre !== "Paying cash" },
  ] },
  { t: "Where you want to live", d: "Pick as many as you like.", f: [
    { k: "areas", l: "Areas", type: "chips", req: true, o: ["Madison", "Huntsville", "Harvest", "Meridianville", "Hazel Green", "Owens Cross Roads", "Athens", "Decatur", "New Market", "Gurley"] },
    { k: "work", l: "Where do you work?", type: "chips", o: ["Redstone Arsenal", "Cummings Research Park", "Downtown Huntsville", "Work from home", "Other"] },
    { k: "commute", l: "Longest commute you'd accept", type: "seg", o: ["15 min", "20 min", "30 min", "45+ min"] },
    { k: "schools", l: "How important are school zones?", type: "seg", o: ["Top priority", "Somewhat", "Not a factor"] },
  ] },
  { t: "The home itself", d: "Your must-haves.", f: [
    { k: "ptype", l: "Property type", type: "chips", req: true, o: ["Single-family", "Townhome", "Condo", "New construction", "Land / acreage"] },
    { k: "beds", l: "Bedrooms (min)", type: "seg", o: ["2+", "3+", "4+", "5+"] },
    { k: "baths", l: "Bathrooms (min)", type: "seg", o: ["1+", "2+", "2.5+", "3+"] },
    { k: "sf", l: "Square feet (min)", type: "text", ph: "e.g. 1,800", half: true }, { k: "lot", l: "Lot size (min)", type: "text", ph: "e.g. 0.25 acre", half: true },
    { k: "stories", l: "Stories", type: "seg", o: ["One-story only", "Any"] },
    { k: "garage", l: "Garage", type: "seg", o: ["Not needed", "1-car+", "2-car+", "3-car+"] },
    { k: "age", l: "Age of home", type: "seg", o: ["Newer (under 10 yrs)", "Any age", "Fixer-upper OK"] },
    { k: "hoa", l: "HOA okay?", type: "seg", o: ["Yes", "Prefer no HOA", "No HOA"] },
  ] },
  { t: "Nice-to-haves and dealbreakers", d: "Last step. Almost done!", f: [
    { k: "nice", l: "Nice to have", type: "chips", o: ["Office", "Bonus room", "Primary on main", "Open kitchen", "Fenced yard", "Pool", "Basement", "Workshop", "In-law suite", "Cul-de-sac", "Sidewalks", "Big lot"] },
    { k: "deal", l: "Dealbreakers", type: "chips", o: ["Busy road", "Septic", "No garage", "Major repairs", "Flood zone", "Steep driveway", "Carpet throughout"] },
    { k: "access", l: "Any features the home must have?", type: "text", ph: "e.g. no stairs to the front door" },
    { k: "tour", l: "When can you tour homes?", type: "chips", o: ["Weekday evenings", "Weekend mornings", "Weekend afternoons", "Flexible"] },
    { k: "notes", l: "Anything else Zack should know?", type: "area", ph: "Describe your dream home in a sentence or two" },
  ] },
];

export const FORM = {
  sell: { steps: SELL_STEPS, title: "Property questionnaire", sub: "About 10 min · feeds your MLS listing" },
  buy: { steps: BUY_STEPS, title: "Your home wish list", sub: "Budget, areas, must-haves · 5 min" },
} as const;

export const visibleSteps = (kind: FormKind, a: Answers): Step[] => FORM[kind].steps.filter((s) => !s.when || s.when(a));
export const visibleFields = (s: Step, a: Answers): Field[] => s.f.filter((f) => !f.when || f.when(a));

export function isBlank(v: Answer | undefined): boolean {
  if (v == null || v === "") return true;
  if (Array.isArray(v)) return !v.length;
  return typeof v === "object" ? !v.age : false;
}

// Required answers still missing on one step, or on the whole form.
export const missingOn = (s: Step, a: Answers): Field[] => visibleFields(s, a).filter((f) => f.req && isBlank(a[f.k]));
export const missingAll = (kind: FormKind, a: Answers): Field[] => visibleSteps(kind, a).flatMap((s) => missingOn(s, a));

const LIMIT: Partial<Record<Field["type"], number>> = { text: 160, num: 12, date: 10, area: 1500 };

// Keeps only questions we ask, with answers we offer. Used on everything a browser sends and on
// everything read back, so odd data never reaches a page. Blanks are kept: they clear an answer.
export function cleanAnswers(kind: FormKind, raw: unknown): Answers {
  const o = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const out: Answers = {};
  for (const f of FORM[kind].steps.flatMap((s) => s.f)) {
    if (!(f.k in o)) continue;
    const v = o[f.k];
    if (f.type === "chips") out[f.k] = Array.isArray(v) ? f.o!.filter((x) => v.includes(x)) : [];
    else if (f.type === "app") {
      const a = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      out[f.k] = { age: APP_AGES.includes(a.age as string) ? (a.age as string) : "", stays: a.stays !== false };
    } else if (f.type === "sel" || f.type === "seg") out[f.k] = f.o!.includes(v as string) ? (v as string) : "";
    else {
      const t = typeof v === "string" ? v.trim().slice(0, LIMIT[f.type]) : "";
      out[f.k] = f.type === "date" && t && !/^\d{4}-\d{2}-\d{2}$/.test(t) ? "" : f.type === "num" ? t.replace(/[^\d.]/g, "") : t;
    }
  }
  return out;
}

export function showAnswer(f: Field, v: Answer): string {
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") return v.age === "None" ? "None" : `${v.age}${v.stays ? ", stays" : ", does not stay"}`;
  if (f.type === "date") return new Date(`${v}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
  return v;
}

export const beforeLeadPaintRule = (a: Answers) => { const y = Number(a.built); return y > 1600 && y < 1978; };

// What Zack should look at first on a seller's answers.
export function worthALook(a: Answers): string[] {
  const label = (k: string) => SELL_STEPS.flatMap((s) => s.f).find((f) => f.k === k)?.l ?? k;
  return [
    ...(beforeLeadPaintRule(a) ? [`Built in ${a.built}: needs the lead-based paint disclosure`] : []),
    ...(a.owners === "No" || a.owners === "Not sure" ? [`Everyone on the deed able to sign: ${a.owners}`] : []),
    ...CONDITION.filter((k) => k !== "c_bond" && (a[k] === "Yes" || a[k] === "Not sure")).map((k) => `${label(k)} ${a[k]}`),
    ...(a.permit === "No" || a.permit === "Not sure" ? [`${label("permit")} ${a.permit}`] : []),
  ];
}

// "$425,000", "425k", "425" and "1.2m" all mean what a person would think they mean.
export function readMoney(v: Answer | undefined): number | undefined {
  const m = typeof v === "string" ? v.toLowerCase().replace(/[$,\s]/g, "").match(/^(\d+(?:\.\d+)?)(k|m)?/) : null;
  if (!m) return undefined;
  const n = Number(m[1]);
  const out = m[2] === "m" ? n * 1e6 : m[2] === "k" || n < 10000 ? n * 1000 : n;
  return out > 0 && out < 1e9 ? Math.round(out) : undefined;
}
const first = (v: Answer | undefined) => { const m = typeof v === "string" ? v.replace(/,/g, "").match(/\d+(?:\.\d+)?|\.\d+/) : null; return m ? Number(m[0]) : undefined; };

// A buyer's wish list as a home search, so matching homes are waiting in the Homes tab.
export function wishToCriteria(a: Answers, year = new Date().getFullYear()): Criteria {
  const kinds = Array.isArray(a.ptype) ? a.ptype : [];
  const map: Record<string, string> = { "Single-family": "house", Townhome: "townhouse", Condo: "condo", "New construction": "house", "Land / acreage": "land" };
  const types = [...new Set(kinds.map((k) => map[k]).filter(Boolean))];
  const areas = Array.isArray(a.areas) ? a.areas : [];
  const [lo, hi] = [readMoney(a.min), readMoney(a.max)];
  const beds = first(a.beds), baths = first(a.baths);
  const lot = first(a.lot);   // acres; a big number like 10,000 is square feet
  // House-only filters would hide every lot, so they're left off when land is on the list.
  const lots = types.includes("land");
  return {
    area: areas.length ? areas.join(" or ") : undefined,
    minPrice: lo && hi && lo > hi ? undefined : lo, maxPrice: hi,
    beds: lots ? undefined : beds, baths: lots || !baths ? undefined : Math.ceil(baths),
    types: types.length ? types : undefined,
    minSqft: lots ? undefined : first(a.sf), minLot: lot && lot > 100 ? Math.round((lot / 43560) * 100) / 100 || undefined : lot,
    minYear: lots ? undefined : kinds.length === 1 && kinds[0] === "New construction" ? year - 1 : a.age === "Newer (under 10 yrs)" ? year - 10 : undefined,
  };
}
