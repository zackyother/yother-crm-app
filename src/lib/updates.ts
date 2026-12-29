// The agent's updates to a client: which earlier ones to show, and every line around them. Also the
// warning about fake wiring instructions while a home is under contract. Plain functions and words, so
// they can be checked without a database. {agent} comes from settings.

const TZ = "America/Chicago";   // the same as src/lib/time.ts, repeated so this file checks on its own
export type Update = { id: string; body: string; posted_at: string | null };

export const UPDATES = {
  earlier: "Earlier updates",
  older: "Show {n} older",
  // Console
  panel: "Earlier updates",
  panelSub: "still on the client\u2019s page under your latest one",
  how: "A new update goes on top, and the one before it moves under Earlier updates. A change within 30 minutes counts as a fix, so the old wording goes away. Clear the box to take an update down.",
};

export const WIRE = {
  buy: { title: "Before you wire any money", body: "Call the closing company first, at a number you looked up yourself. Scammers send fake wiring instructions that look real. {agent} will never email or text you new ones." },
  sell: { title: "Before you send money or bank details", body: "Call the closing company first, at a number you looked up yourself. Scammers send fake emails that look real. {agent} will never email or text you new wiring instructions." },
  answer: "wire-fraud",
  tip: "wire fraud",
  ask: "Hi {agent}, a question about sending money for closing: ",
};

// Everything but the one already on top of the page. `rows` come newest first.
export function earlierUpdates(rows: Update[], latest: string | null): Update[] {
  const top = latest?.trim();
  return top && rows[0]?.body.trim() === top ? rows.slice(1) : rows;
}

const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

// "Today", "Yesterday", "Fri, Dec 18", and the year once it's a different one. Huntsville days.
export function postedOn(iso: string | null, now = new Date()): string | null {
  if (!iso) return null;
  const d = new Date(iso), day = ymd(d), today = ymd(now);
  const apart = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
  if (apart === 0) return "Today";
  if (apart === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) });
}
