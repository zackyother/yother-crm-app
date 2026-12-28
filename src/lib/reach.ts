// Listing reach: daily views / saves / shares per source, rolled up for the seller's page,
// the console and the weekly seller text.

export type ReachRow = {
  stat_date: string; source: string; views: number; saves: number | null; shares: number | null; origin: string;
};

export type SourceTotals = { source: string; views: number; saves: number; shares: number; week: number; prevWeek: number };

export type ReachSummary = {
  sources: SourceTotals[];
  total: { views: number; saves: number; shares: number };
  week: { views: number; saves: number; shares: number; from: string; to: string };
  prevWeek: { views: number; saves: number; shares: number };
  change: number | null;          // week-over-week views, as a whole percent; null when there's no week before
  since: string; latest: string;
  sample: boolean;                // any sample row: label the numbers as sample
};

export const SOURCE_ORDER = ["Zillow", "Realtor.com", "Homes.com", "Instagram", "Facebook", "Other"];

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// The "week" is the 7 days ending on the newest day we have numbers for (reports arrive a day
// late, so ending on today would always look like a drop).
export function summarizeReach(rows: ReachRow[]): ReachSummary | null {
  if (!rows.length) return null;
  const latest = rows.reduce((m, r) => (r.stat_date > m ? r.stat_date : m), rows[0].stat_date);
  const since = rows.reduce((m, r) => (r.stat_date < m ? r.stat_date : m), rows[0].stat_date);
  const from = addDays(latest, -6), prevFrom = addDays(latest, -13), prevTo = addDays(latest, -7);
  const by = new Map<string, SourceTotals>();
  const total = { views: 0, saves: 0, shares: 0 }, week = { views: 0, saves: 0, shares: 0 }, prev = { views: 0, saves: 0, shares: 0 };
  let prevDays = 0;
  for (const r of rows) {
    const s = by.get(r.source) ?? { source: r.source, views: 0, saves: 0, shares: 0, week: 0, prevWeek: 0 };
    const v = r.views ?? 0, sv = r.saves ?? 0, sh = r.shares ?? 0;
    s.views += v; s.saves += sv; s.shares += sh;
    total.views += v; total.saves += sv; total.shares += sh;
    if (r.stat_date >= from) { s.week += v; week.views += v; week.saves += sv; week.shares += sh; }
    else if (r.stat_date >= prevFrom && r.stat_date <= prevTo) { s.prevWeek += v; prev.views += v; prev.saves += sv; prev.shares += sh; prevDays++; }
    by.set(r.source, s);
  }
  const sources = [...by.values()].sort((a, b) => {
    const ia = SOURCE_ORDER.indexOf(a.source), ib = SOURCE_ORDER.indexOf(b.source);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const change = prevDays && prev.views > 0 ? Math.round(((week.views - prev.views) / prev.views) * 100) : null;
  return {
    sources, total, week: { ...week, from, to: latest }, prevWeek: prev, change, since, latest,
    sample: rows.some((r) => r.origin === "sample"),
  };
}

export type ReachDay = { date: string; label: string; views: number | null };

// The same seven days one at a time, all sites together. A day nobody reported is null, never 0.
// With fewer than three days in, there's no week to draw.
export function weekByDay(rows: ReachRow[]): ReachDay[] {
  if (!rows.length) return [];
  const latest = rows.reduce((m, r) => (r.stat_date > m ? r.stat_date : m), rows[0].stat_date);
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.stat_date, (by.get(r.stat_date) ?? 0) + (r.views ?? 0));
  const days = Array.from({ length: 7 }, (_, i) => addDays(latest, i - 6)).map((date) => ({
    date, views: by.get(date) ?? null,
    label: new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
  }));
  return days.filter((d) => d.views != null).length >= 3 ? days : [];
}

export const shortDay = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export const n0 = (n: number) => n.toLocaleString("en-US");

// "up 12% from the week before" / "down 5% ..." / "about the same as the week before"
export function changeWords(change: number | null) {
  if (change == null) return null;
  if (Math.abs(change) < 3) return "about the same as the week before";
  return `${change > 0 ? "up" : "down"} ${Math.abs(change)}% from the week before`;
}

// One short line for the weekly seller text, e.g.
// "486 views and 14 saves this week, up 12% from the week before"
export function reachLine(s: ReachSummary) {
  const parts = [`${n0(s.week.views)} view${s.week.views === 1 ? "" : "s"}`];
  if (s.week.saves) parts.push(`${n0(s.week.saves)} save${s.week.saves === 1 ? "" : "s"}`);
  const c = changeWords(s.change);
  return `${parts.join(" and ")} this week${c ? `, ${c}` : ""}`;
}
