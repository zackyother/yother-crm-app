import { TZ } from "@/lib/time";
import { CAL, DATE_MINUTES, fill, TOUR_MINUTES, type CalWho } from "@/lib/calendar-wording";

// "Add to calendar": what goes in, the calendar file (iPhone, Mac, Outlook) and the Google link.
// Checked by scripts/check-calendar.mjs. Only what the client already sees on their own page goes in:
// the home, the time, and the agent's own name and number.
//
// Times are written in UTC, which every calendar turns into the right local time, so a phone set to
// another time zone still shows 1:00 PM in Huntsville at the right moment.

export type CalEvent = { uid: string; title: string; start: Date | string; end: Date | string; place: string | null; notes: string; open: boolean };   // a plain "2027-01-06" is all day
export type CalTour = { id: string; address: string | null; city?: string | null; at: string | null; open?: boolean };
export type CalSheet = { what: string; when: string | null; rows: { name: string; sub: string; href: string; away: boolean }[]; warn: string | null; hint: string | null; copy: string };

const MIN = 60000;
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const clock = (d: Date) => d.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
const nice = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const nextDay = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
const street = (address: string) => address.split(",")[0].trim();

// A home's address can end with where its time stands: "(time not confirmed yet)", "(showing cancelled)",
// "(that time isn't available)". Any other ending is part of the address.
export function readHome(address: string | null): { home: string | null; state: "set" | "open" | "off" } {
  const m = address?.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  if (m && /not confirmed|unconfirmed/i.test(m[2])) return { home: m[1].trim() || null, state: "open" };
  if (m && /cancell?ed|declined|(isn.t|not) available/i.test(m[2])) return { home: m[1].trim() || null, state: "off" };
  return { home: address?.trim() || null, state: "set" };
}

type Tour = CalEvent & { id: string; day: string; start: Date; end: Date; home: string };

// Every showing still ahead, soonest first. Each gets half an hour, or less when the next one starts
// sooner, so back-to-back showings don't overlap.
export function tourEvents(tours: CalTour[], w: CalWho, now = Date.now()): Tour[] {
  const rows = tours.flatMap((t) => {
    const { home, state: said } = readHome(t.address), state = t.open ? "open" : said, start = t.at ? new Date(t.at) : null;
    return start && state !== "off" && start.getTime() > now ? [{ t, home, state, start }] : [];
  }).sort((a, b) => a.start.getTime() - b.start.getTime());
  return rows.map(({ t, home, state, start }) => {
    const next = rows.find((r) => r.start > start)?.start.getTime() ?? Infinity;
    const name = home ? street(home) : t.city ? fill(CAL.tourCity, w, { city: t.city }) : CAL.tourNoAddress, open = state === "open";
    return {
      id: t.id, day: ymd(start), home: name, open, start, end: new Date(Math.min(start.getTime() + TOUR_MINUTES * MIN, next)),
      uid: `tour-${t.id}@client-portal`, title: fill(open ? CAL.tourOpen : CAL.tour, w, { home: name }), place: home,
      notes: [open && CAL.openNote, fill(CAL.with, w), fill(CAL.latest, w)].filter(Boolean).join("\n"),
    };
  });
}

// A whole day as one entry, for the calendars that take one at a time (Google) or file several under a
// separate calendar (Outlook).
export function dayEvent(list: Tour[], deal: string, w: CalWho): CalEvent {
  const k = list.filter((t) => t.open).length;
  return {
    uid: `tours-${list[0].day}-${deal}@client-portal`, start: list[0].start, end: list[list.length - 1].end, place: list[0].place, open: k > 0,
    title: fill(k ? CAL.dayOpen : CAL.day, w, { n: list.length, k }),
    notes: [...list.map((t) => fill(CAL.dayLine, w, { time: clock(t.start), home: (t.place ?? t.home) + (t.open ? CAL.notYet : "") })), "", fill(CAL.with, w), fill(CAL.latest, w)].join("\n"),
  };
}

// A deadline or a closing. A plain date, or one set to midnight Central, is all day.
export function dateEvent(d: { id: string; label: string; at: string }, deal: { id: string; address: string | null }, w: CalWho): CalEvent {
  const at = DAY.test(d.at) ? null : new Date(d.at), allDay = !at || clock(at) === "12:00 AM";
  const start = allDay ? (at ? ymd(at) : d.at) : at!, home = deal.address && /\d/.test(deal.address) ? street(deal.address) : null;
  return {
    uid: `date-${d.id === "closing" ? `closing-${deal.id}` : d.id}@client-portal`, title: home ? fill(CAL.date, w, { label: d.label, home }) : d.label, start,
    end: typeof start === "string" ? nextDay(start) : new Date(start.getTime() + DATE_MINUTES * MIN),
    place: null, open: false, notes: [fill(CAL.with, w), fill(CAL.latestDates, w)].join("\n"),
  };
}

// ---- The calendar file (RFC 5545) and the Google link --------------------------------------------
const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const plain = (s: string) => s.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ");
const safe = (s: string) => plain(s).replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
// Lines over 75 bytes carry on after a line break and a space, never in the middle of a letter.
const fold = (line: string) => {
  let out = "", n = 0;
  for (const ch of line) { const b = Buffer.byteLength(ch); if (n + b > 75) { out += "\r\n "; n = 1; } out += ch; n += b; }
  return out;
};

export function icsFile(events: CalEvent[], now = new Date()): string {
  // Each entry keeps the same id, and the number goes up over time, so Google and Outlook can replace the
  // old one when they're given it again. An iPhone may skip it, so the sheet says to delete the old one first.
  const seq = Math.max(0, Math.floor((now.getTime() - Date.UTC(2026, 0, 1)) / MIN));
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Client portal//Add to calendar//EN", "CALSCALE:GREGORIAN"];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${stamp(now)}`, `SEQUENCE:${seq}`);
    if (typeof e.start === "string") lines.push(`DTSTART;VALUE=DATE:${e.start.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${(e.end as string).replace(/-/g, "")}`, "TRANSP:TRANSPARENT");
    else lines.push(`DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end as Date)}`, "TRANSP:OPAQUE");
    lines.push(`SUMMARY:${safe(e.title)}`, `DESCRIPTION:${safe(e.notes)}`);
    if (e.place) lines.push(`LOCATION:${safe(e.place)}`);
    lines.push(`STATUS:${e.open ? "TENTATIVE" : "CONFIRMED"}`);
    if (e.open) lines.push("X-MICROSOFT-CDO-BUSYSTATUS:TENTATIVE");
    lines.push("END:VEVENT");
  }
  return [...lines, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}

export function googleLink(e: CalEvent): string {
  const at = (d: Date | string) => (typeof d === "string" ? d.replace(/-/g, "") : stamp(d));
  const q = new URLSearchParams({ action: "TEMPLATE", text: plain(e.title), dates: `${at(e.start)}/${at(e.end)}`, details: plain(e.notes), ctz: TZ });
  if (e.place) q.set("location", plain(e.place));
  return `https://calendar.google.com/calendar/render?${q}`;
}

// A showing as the client's page names it. When the seller keeps the address off the internet, only the
// town is on their page, so only the town goes in. Where the time stands comes from the agent's own line.
type TourRow = { id: string; address: string | null; tour_at: string | null; listings: { unparsed_address: string | null; city: string | null; internet_address_display_yn: boolean } | null };
export function calTour({ id, address, tour_at: at, listings: l }: TourRow): CalTour {
  if (!l) return { id, address, at };
  const { state } = readHome(address), shown = l.internet_address_display_yn ? [l.unparsed_address, l.city].filter(Boolean).join(", ") || null : null;
  return { id, address: shown, city: l.city, at: state === "off" ? null : at, open: state === "open" };
}

// ---- What each button opens ----------------------------------------------------------------------
const file = (q: Record<string, string>) => `/api/calendar?${new URLSearchParams(q)}`;
const rowsOf = (apple: string, google: string, outlook: string, subs?: [string, string]) => [
  { name: CAL.apple, sub: subs?.[0] ?? CAL.appleSub, href: apple, away: false },
  { name: CAL.google, sub: subs?.[1] ?? CAL.googleSub, href: google, away: true },
  { name: CAL.outlook, sub: subs?.[1] ?? CAL.outlookSub, href: outlook, away: false },
];
const whenOf = (e: CalEvent) => (typeof e.start === "string" ? nice(e.start) : `${nice(ymd(e.start))}, ${clock(e.start)}`);

// One button per showing still ahead, and one for each day that has two or more.
export function tourSheets(tours: CalTour[], deal: string, w: CalWho, now = Date.now()) {
  const list = tourEvents(tours, w, now), one = new Map<string, CalSheet>();
  for (const t of list) {
    const href = file({ deal, tour: t.id });
    one.set(t.id, { what: t.home, when: whenOf(t), rows: rowsOf(href, googleLink(t), href), warn: t.open ? CAL.waiting : null, hint: null, copy: CAL.copy });
  }
  const all = [...new Set(list.map((t) => t.day))].map((d) => list.filter((t) => t.day === d)).filter((l) => l.length > 1);
  const days = all.map((l) => {
    const day = l[0].day, n = l.length, k = l.filter((t) => t.open).length;
    return {
      label: fill(n < list.length ? CAL.addThatDay : CAL.addDay, w, { n, day: nice(day) }),
      sheet: {
        what: fill(CAL.day, w, { n }), when: whenOf(l[0]).replace(/, ([^,]*)$/, `, $1 to ${clock(l[n - 1].end)}`),
        rows: rowsOf(file({ deal, day }), googleLink(dayEvent(l, deal, w)), file({ deal, day, one: "1" }), [fill(CAL.separate, w, { n }), fill(CAL.together, w, { n })]),
        warn: k ? fill(k === 1 ? CAL.waitingOne : CAL.waitingMore, w, { k }) : null, hint: null, copy: CAL.copy,
      } satisfies CalSheet,
    };
  });
  return { one, days };
}

// One button per key date, and one for all of them where a calendar can take them together.
export function dateSheets(dates: { id: string; label: string; at: string }[], deal: { id: string; address: string | null }, w: CalWho) {
  const one = new Map(dates.map((d) => {
    const e = dateEvent(d, deal, w), href = file({ deal: deal.id, date: d.id });
    return [d.id, { what: d.label, when: whenOf(e), rows: rowsOf(href, googleLink(e), href), warn: null, hint: null, copy: CAL.copyDates } satisfies CalSheet];
  }));
  const all: CalSheet | null = dates.length > 1 ? { what: CAL.dates, when: fill(CAL.separate, w, { n: dates.length }), rows: rowsOf(file({ deal: deal.id, date: "all" }), "", "").slice(0, 1), warn: null, hint: CAL.datesOneByOne, copy: CAL.copyDates } : null;
  return { one, all };
}
