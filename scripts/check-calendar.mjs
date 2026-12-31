// Checks "Add to calendar": what goes in the file and the Google link, and that 1:00 PM in Huntsville is
// 1:00 PM in Huntsville whatever time zone the server or the phone is in. No network, no database.
//   node --experimental-strip-types scripts/check-calendar.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const src = new URL("../src/", import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => next(spec.startsWith("@/") ? new URL(spec.slice(2) + ".ts", src).href : spec, ctx) });
const { calTour, dateEvent, dateSheets, dayEvent, googleLink, icsFile, readHome, tourEvents, tourSheets } = await import("../src/lib/calendar.ts");
const { CAL, calWho, fill } = await import("../src/lib/calendar-wording.ts");
const { keyDates } = await import("../src/lib/key-dates.ts");

const w = calWho({ agent_name: "Sample Agent", brokerage_name: "Sample Realty, LLC", agent_phone: "256-555-0100" }, "https://portal.invalid/deal?deal=D");
const now = Date.parse("2026-12-31T17:00:00Z");
const T = (id, address, at, listings = null) => ({ id, address, tour_at: at, listings });
const SUNDAY = [
  T("b", "2 Sample Ave, Huntsville, AL 35801", "2027-01-03T19:30:00+00:00"), T("a", "1 Sample St, Huntsville, AL 35801", "2027-01-03T19:00:00+00:00"),
  T("c", "3 Sample Dr, Huntsville, AL 35802", "2027-01-03T19:45:00+00:00"), T("d", "4 Sample Rd, Huntsville, AL 35801 (time not confirmed yet)", "2027-01-03T20:00:00+00:00"),
].map(calTour);

// Reads a calendar file the way a calendar does, and fails on anything the format doesn't allow.
function read(ics) {
  assert.ok(ics.endsWith("END:VCALENDAR\r\n") && !/[^\r]\n|\r[^\n]/.test(ics), "every line ends with CRLF");
  for (const l of ics.split("\r\n")) assert.ok(Buffer.byteLength(l) <= 75, `too long: ${l}`);
  const lines = ics.replace(/\r\n[ \t]/g, "").trim().split("\r\n"), out = []; let e = null;
  assert.deepEqual([lines[0], lines[1], lines.at(-1)], ["BEGIN:VCALENDAR", "VERSION:2.0", "END:VCALENDAR"]);
  for (const l of lines) {
    if (l === "BEGIN:VEVENT") { assert.equal(e, null); e = {}; } else if (l === "END:VEVENT") { out.push(e); e = null; }
    else if (e) { const [, k, v] = l.match(/^([A-Z-]+(?:;[A-Z]+=[A-Z]+)?):(.*)$/s) ?? assert.fail(l); assert.ok(!(k in e), `${k} twice`); e[k] = v; if (/SUMMARY|DESCRIPTION|LOCATION/.test(k)) assert.ok(!/(^|[^\\])(\\\\)*[,;]/.test(v), `a bare comma in ${k}`); }
  }
  for (const x of out) for (const k of ["UID", "DTSTAMP", "SUMMARY", "SEQUENCE"]) assert.ok(x[k], `${k} missing`);
  assert.equal(new Set(out.map((x) => x.UID)).size, out.length, "one id each"); return out;
}
const utc = (s) => new Date(s.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, "$1-$2-$3T$4:$5:$6Z"));
const inZone = (s, tz) => utc(s).toLocaleString("en-US", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

for (const zone of ["UTC", "America/Chicago", "Asia/Tokyo", "Pacific/Honolulu", "Pacific/Kiritimati"]) {
  process.env.TZ = zone; assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, zone);
  const list = tourEvents(SUNDAY, w, now), ev = read(icsFile(list, new Date(now)));
  // In time order, right in Huntsville, and the same moment anywhere else.
  assert.deepEqual(ev.map((e) => inZone(e.DTSTART, "America/Chicago")), ["Jan 3, 1:00 PM", "Jan 3, 1:30 PM", "Jan 3, 1:45 PM", "Jan 3, 2:00 PM"], zone);
  assert.equal(inZone(ev[0].DTSTART, "America/New_York"), "Jan 3, 2:00 PM");
  // Half an hour each, shorter where the next one starts sooner, so none overlap.
  assert.deepEqual(ev.map((e) => (utc(e.DTEND) - utc(e.DTSTART)) / 60000), [30, 15, 15, 30]);
  // Only the unconfirmed one says so, in its name, its note and its status.
  assert.deepEqual(ev.map((e) => e.STATUS), ["CONFIRMED", "CONFIRMED", "CONFIRMED", "TENTATIVE"]);
  assert.equal(ev[3].SUMMARY, "Not confirmed yet\\, showing: 4 Sample Rd"); assert.ok(ev[3].DESCRIPTION.startsWith(CAL.openNote)); assert.equal(ev[3].LOCATION, "4 Sample Rd\\, Huntsville\\, AL 35801");
  assert.ok(ev.slice(0, 3).every((e) => !/not confirmed/i.test(e.SUMMARY + e.DESCRIPTION)));
  // The day in one entry: first start to last end, every home and time, the unconfirmed one marked.
  const [one] = read(icsFile([dayEvent(list, "D", w)], new Date(now)));
  assert.equal(inZone(one.DTSTART, "America/Chicago") + inZone(one.DTEND, "America/Chicago"), "Jan 3, 1:00 PMJan 3, 2:30 PM");
  assert.equal(one.SUMMARY, "4 showings with Sample (1 not confirmed yet)"); assert.equal(one.STATUS, "TENTATIVE");
  assert.ok(one.DESCRIPTION.includes("2:00 PM: 4 Sample Rd\\, Huntsville\\, AL 35801 (not confirmed yet)\\n"), one.DESCRIPTION);
  // Google gets the same moments, spelled out in UTC.
  const g = new URL(googleLink(list[0])); assert.equal(g.origin, "https://calendar.google.com"); assert.equal(g.searchParams.get("dates"), "20270103T190000Z/20270103T193000Z"); assert.equal(g.searchParams.get("location"), "1 Sample St, Huntsville, AL 35801");
  assert.match(new URL(googleLink(list[3])).searchParams.get("text"), /^Not confirmed yet/);
  // Summer time: 1:00 PM in July is 18:00 UTC.
  assert.equal(read(icsFile(tourEvents([calTour(T("s", "1 Sample St", "2027-07-04T18:00:00+00:00"))], w, now)))[0].DTSTART, "20270704T180000Z");

  // A date with no time (or midnight Central) is all day and ends the next day, on the days the clocks change too.
  const D = (at, label = "Home inspection") => read(icsFile([dateEvent({ id: "s1", label, at }, { id: "D", address: "9 Sample Ln, Huntsville" }, w)]))[0];
  for (const [at, from, to] of [["2027-01-06T06:00:00+00:00", "20270106", "20270107"], ["2027-02-12", "20270212", "20270213"], ["2027-03-14T06:00:00+00:00", "20270314", "20270315"], ["2027-07-01T05:00:00+00:00", "20270701", "20270702"], ["2026-12-31", "20261231", "20270101"]]) {
    const e = D(at); assert.deepEqual([e["DTSTART;VALUE=DATE"], e["DTEND;VALUE=DATE"], e.TRANSP], [from, to, "TRANSPARENT"], `${zone} ${at}`);
  }
  const timed = D("2027-01-06T22:00:00+00:00"); assert.equal(inZone(timed.DTSTART, "America/Chicago"), "Jan 6, 4:00 PM"); assert.equal(timed.SUMMARY, "Home inspection: 9 Sample Ln"); assert.ok(!timed.LOCATION);
}

// Cancelled, declined, past and untimed showings have no button. A plain (…) in an address stays.
assert.equal(tourEvents([T("x", "1 A St (showing cancelled)", "2027-01-03T19:00:00Z"), T("y", "1 B St (that time isn't available)", "2027-01-03T19:00:00Z"), T("z", "1 C St", null), T("p", "1 D St", "2026-12-31T16:59:00Z")].map(calTour), w, now).length, 0);
assert.deepEqual(readHome("Lot 4 Main St (corner)"), { home: "Lot 4 Main St (corner)", state: "set" });
// Two at the same minute both keep their half hour.
assert.deepEqual(tourEvents([T("x", "1 A St", "2027-01-03T19:00:00Z"), T("y", "1 B St", "2027-01-03T19:00:00Z")].map(calTour), w, now).map((e) => (e.end - e.start) / 60000), [30, 30]);

// A seller who keeps the address off the internet: the town, and never the address the agent typed.
const hidden = tourEvents([calTour(T("h", "44 Secret Way, Huntsville (time not confirmed yet)", "2027-01-03T19:00:00Z", { unparsed_address: "44 Secret Way", city: "Huntsville", internet_address_display_yn: false }))], w, now);
assert.ok(!/Secret/.test(icsFile(hidden) + googleLink(hidden[0]))); assert.equal(hidden[0].title, "Not confirmed yet, showing: a home in Huntsville");

// Added again later: same id, higher number, for the calendars that replace an entry they already have.
const [first] = read(icsFile(tourEvents(SUNDAY, w, now), new Date(now))), [again] = read(icsFile(tourEvents(SUNDAY, w, now), new Date(now + 3600e3)));
assert.equal(first.UID, again.UID); assert.ok(+again.SEQUENCE > +first.SEQUENCE && +again.SEQUENCE < 2 ** 31);

// Odd names can't break out of their line, and long ones fold between letters.
const odd = read(icsFile(tourEvents([calTour(T("o", "1 “Señor” Ünïcode; Way\r\nBEGIN:VALARM \\ 🏡🏡🏡🏡🏡🏡🏡🏡🏡🏡🏡🏡🏡🏡🏡🏡🏡🏡🏡🏡", "2027-01-03T19:00:00Z"))], w, now)));
assert.equal(odd.length, 1); assert.ok(!("BEGIN" in odd[0]) && odd[0].SUMMARY.includes("Señor") && !odd[0].SUMMARY.includes("\uFFFD"));

// The buttons: one each, one for the day, and one per day when there are two such days.
const s = tourSheets(SUNDAY, "D", w, now); assert.equal(s.one.size, 4); assert.deepEqual(s.days.map((d) => d.label), ["Add all 4 to calendar"]);
assert.equal(s.days[0].sheet.when, "Sun, Jan 3, 1:00 PM to 2:30 PM"); assert.equal(s.days[0].sheet.warn, CAL.waitingOne); assert.equal(s.one.get("a").warn, null); assert.equal(s.one.get("d").warn, CAL.waiting);
assert.equal(tourSheets(SUNDAY.slice(0, 1), "D", w, now).days.length, 0);
const more = tourSheets([...SUNDAY, calTour(T("e", "5 E St", "2027-01-05T19:00:00Z")), calTour(T("f", "6 F St", "2027-01-05T20:00:00Z"))], "D", w, now); assert.deepEqual(more.days.map((d) => d.label), ["Add all 4 on Sun, Jan 3", "Add all 2 on Tue, Jan 5"]);

// Two on one day and one on another: the button says which day, so nobody thinks it has all three.
assert.deepEqual(tourSheets([...SUNDAY.slice(0, 2), calTour(T("e", "5 E St", "2027-01-05T19:00:00Z"))], "D", w, now).days.map((d) => d.label), ["Add all 2 on Sun, Jan 3"]);

// Key dates: the closing is one of them unless a step already is, and done or passed steps aren't.
const until = (v) => Math.round((Date.parse(v.slice(0, 10)) - Date.parse("2026-12-31")) / 864e5);
const step = (id, label, due_at, done = false) => ({ id, label, due_at, done });
const kd = keyDates([step("2", "Home inspection", "2027-01-06T06:00:00Z"), step("1", "Earnest money", "2027-01-02T06:00:00Z"), step("3", "Old", "2026-12-01T06:00:00Z"), step("4", "Did it", "2027-01-05T06:00:00Z", true)], "2027-02-12", until);
assert.deepEqual(kd.map((d) => d.id), ["1", "2", "closing"]);
// Moved on the deal but not on the checklist: the deal's date counts, as it does at the top of the page.
const moved = (on) => keyDates([step("c", "Closing", "2027-02-10T06:00:00Z")], on, until).map((d) => [d.id, d.at]);
assert.deepEqual([moved("2027-02-12"), moved("2027-02-10"), moved(null)], [[["c", "2027-02-12"]], [["c", "2027-02-10T06:00:00Z"]], [["c", "2027-02-10T06:00:00Z"]]]);
const ds = dateSheets(kd, { id: "D", address: "Next home (search in progress)" }, w); assert.equal(ds.one.get("1").when, "Sat, Jan 2"); assert.equal(ds.all.rows.length, 1); assert.equal(ds.all.hint, CAL.datesOneByOne);
assert.equal(dateEvent(kd[2], { id: "D", address: null }, w).uid, "date-closing-D@client-portal");

// Nothing left unfilled, and nothing in the wording says a time is confirmed when we don't know that.
assert.ok(!/\{\w+\}/.test(icsFile([...tourEvents(SUNDAY, w, now), dayEvent(tourEvents(SUNDAY, w, now), "D", w)]) + JSON.stringify([...s.one.values(), s.days, ds.all])));
assert.ok(Object.values(CAL).every((l) => !l.includes("\u2014") && !l.includes("!"))); assert.equal(fill("{agent} {nope}", w), "Sample {nope}");
console.log("Add to calendar: all good");
