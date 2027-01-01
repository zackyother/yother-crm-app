import { TZ } from "@/lib/time";

// RE Dashboard (the prototype's "Home Hub"): what a client sees after closing on a home they bought (matches the prototype's
// "Home Hub" screen). Everything here is worked out from the closing date and today's date, so
// it needs no database change. Facts follow src/lib/answers.ts (reviewed December 2026).

export type Reminder = {
  id: string;
  date: string;          // YYYY-MM-DD
  label: string;
  note: string;
  tip?: string;          // answer id in src/lib/answers.ts for the "i"
  tag?: string;          // small chip, like "Lowers your tax"
  repeats?: boolean;     // comes back next time once marked done
};

type Ymd = { y: number; m: number; d: number };
const pad = (n: number) => String(n).padStart(2, "0");
const str = ({ y, m, d }: Ymd) => `${y}-${pad(m)}-${pad(d)}`;
const parse = (s: string): Ymd => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return { y, m, d }; };
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function todayCentral(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function daysBetween(a: string, b: string): number {
  const [x, y] = [parse(a), parse(b)].map((p) => Date.UTC(p.y, p.m - 1, p.d));
  return Math.round((y - x) / 86400000);
}

// nth Sunday of a month (n = 1 or 2), as a day of the month.
function nthSunday(y: number, m: number, n: number): number {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return 1 + ((7 - first) % 7) + 7 * (n - 1);
}

// First date on or after `from` that falls on month/day.
function nextOn(from: string, m: number, d: number): string {
  const f = parse(from);
  const same = str({ y: f.y, m, d });
  return cmp(same, from) >= 0 ? same : str({ y: f.y + 1, m, d });
}

// The homestead deadline for a home bought on that day: own and live there on Oct 1, then apply by
// Dec 31 of that year. One time only.
export function homesteadBy(closingOn: string): string {
  return str({ y: parse(nextOn(closingOn, 10, 1)).y, m: 12, d: 31 });
}

// Land has no house to live in or look after, so it gets the money dates only.
export function homeownerReminders(closingOn: string | null, today = todayCentral(), land = false): Reminder[] {
  const out: Reminder[] = [];
  const t = parse(today);

  if (closingOn) {
    const deadline = homesteadBy(closingOn);
    if (!land && cmp(deadline, today) >= 0) {
      out.push({
        id: "homestead", date: deadline, label: "File your homestead exemption", tip: "homestead", tag: "Lowers your tax",
        note: `Own and live here on Oct 1, ${parse(deadline).y}, then apply with your county tax assessor by Dec 31. Bring your deed and license.`,
      });
    }

    // First mortgage payment: usually the 1st of the second month after closing.
    const c = parse(closingOn);
    const pm = c.m + 2;
    const pay = str({ y: c.y + Math.floor((pm - 1) / 12), m: ((pm - 1) % 12) + 1, d: 1 });
    if (cmp(pay, today) >= 0) {
      out.push({
        id: "first-payment", date: pay, label: "First mortgage payment, usually", tip: "first-payment",
        note: "If you have a loan. Your lender's welcome letter has the exact date and where to pay.",
      });
    }
  }

  // Property taxes: due Oct 1, late after Dec 31. Between those dates, the late date is what matters,
  // unless they closed inside that window (the bill was settled at closing).
  const oct1This = str({ y: t.y, m: 10, d: 1 });
  const inWindow = cmp(today, oct1This) >= 0;
  const closedInWindow = !!closingOn && cmp(closingOn, oct1This) >= 0;
  out.push(inWindow && !closedInWindow
    ? { id: "property-taxes", date: str({ y: t.y, m: 12, d: 31 }), label: "Pay property taxes by Dec 31", tip: "property-taxes", repeats: true,
        note: "Due Oct 1, late after Dec 31. If your lender keeps an escrow account, they pay it for you." }
    : { id: "property-taxes", date: nextOn(inWindow ? str({ y: t.y + 1, m: 1, d: 1 }) : today, 10, 1), label: "Property taxes are due", tip: "property-taxes", repeats: true,
        note: "Due Oct 1, late after Dec 31. If your lender keeps an escrow account, they pay it for you." });

  // Form 1098 from the lender, from the January after the year they closed.
  const ownedFrom = closingOn ? str({ y: parse(closingOn).y, m: 12, d: 31 }) : today;
  const jan31 = nextOn(cmp(ownedFrom, today) > 0 ? ownedFrom : today, 1, 31);
  out.push({ id: "f1098", date: jan31, label: "Mortgage interest statement arrives", repeats: true,
    note: "If you have a loan, your lender sends Form 1098 for your taxes by Jan 31." });

  if (land) return soonest(out, today);

  // HVAC filter: the 15th of this month, or next month once it has passed.
  const filter = t.d <= 15 ? str({ y: t.y, m: t.m, d: 15 }) : str({ y: t.m === 12 ? t.y + 1 : t.y, m: t.m === 12 ? 1 : t.m + 1, d: 15 });
  out.push({ id: "hvac", date: filter, label: "Change your HVAC filter", tip: "hvac-filter", repeats: true,
    note: "Every 1 to 3 months, more often with pets." });

  // Smoke and CO alarms: when the clocks change (2nd Sunday in March, 1st Sunday in November).
  const changes = [t.y, t.y + 1].flatMap((y) => [str({ y, m: 3, d: nthSunday(y, 3, 2) }), str({ y, m: 11, d: nthSunday(y, 11, 1) })]);
  out.push({ id: "alarms", date: changes.find((d) => cmp(d, today) >= 0)!, label: "Test smoke and CO alarms", tip: "alarms", repeats: true,
    note: "Easy rule: test them when the clocks change." });

  return soonest(out, today);
}
const soonest = (all: Reminder[], today: string) => all.filter((r) => daysBetween(today, r.date) <= 430).sort((a, b) => cmp(a.date, b.date));

export const SEASONS = ["Spring", "Summer", "Fall", "Winter"] as const;
export type Season = (typeof SEASONS)[number];

export function seasonOf(today = todayCentral()): Season {
  const m = parse(today).m;
  return m >= 3 && m <= 5 ? "Spring" : m >= 6 && m <= 8 ? "Summer" : m >= 9 && m <= 11 ? "Fall" : "Winter";
}

// The ticks are kept by place in the list, so add new ones at the end.
export const SEASON_TASKS: Record<Season, { text: string; tip?: string }[]> = {
  Spring: [
    { text: "Check the roof and trim trees before storm season", tip: "storm-prep" },
    { text: "Service the A/C before summer" },
    { text: "Test smoke and CO alarms", tip: "alarms" },
    { text: "Clean the dryer vent", tip: "dryer-vent" },
    { text: "Check sprinklers and outdoor faucets" },
  ],
  Summer: [
    { text: "Change the HVAC filter (every 1 to 3 months)", tip: "hvac-filter" },
    { text: "Inspect the deck and fence; reseal if needed" },
    { text: "Check for termite activity near the foundation", tip: "termites" },
    { text: "Clean the refrigerator coils" },
  ],
  Fall: [
    { text: "Clean the gutters after the leaves drop" },
    { text: "Service the heat before winter" },
    { text: "Test smoke and CO alarms", tip: "alarms" },
    { text: "Shut off and cover outdoor faucets before the first freeze", tip: "freeze-prep" },
    { text: "Review homeowners insurance before it renews" },
  ],
  Winter: [
    { text: "Flush the water heater" },
    { text: "Keep crawl space vents closed on hard freezes", tip: "freeze-prep" },
    { text: "Check the caulk around windows, tubs and showers" },
    { text: "Watch for your mortgage interest statement (Form 1098) in January" },
  ],
};

// The first year in the home, as a list of check points from the closing date.
export const FIRST_YEAR: { at: number; when: string; what: string; tip?: string }[] = [
  { at: 0, when: "Day 1", what: "Set up utilities and internet in your name", tip: "first-week" },
  { at: 7, when: "Week 1", what: "Change the locks and find your shutoffs", tip: "locks-shutoffs" },
  { at: 30, when: "Day 30", what: "Check on your homestead exemption", tip: "homestead" },
  { at: 90, when: "Day 90", what: "First maintenance walk-around" },
  { at: 182, when: "Month 6", what: "Review your insurance and home warranty" },
  { at: 365, when: "1 year", what: "Home anniversary: ask Zack for a value update", tip: "home-value" },
];

// Every answer an "i" on this screen opens.
export const HUB_TIPS: Record<string, string> = {
  homestead: "Homestead exemption", "property-taxes": "Property taxes", "first-payment": "First mortgage payment",
  "first-week": "Your first week", "locks-shutoffs": "Locks and shutoffs", "home-value": "Your home's value",
  "hvac-filter": "HVAC filters", alarms: "Smoke and CO alarms", "storm-prep": "Storm season", "freeze-prep": "Freezing weather",
  "dryer-vent": "Your dryer vent", termites: "Termites",
};
