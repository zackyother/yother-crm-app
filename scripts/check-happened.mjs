// Checks the story behind "Everything that's happened" (no network, no database):
//   node --experimental-strip-types scripts/check-happened.mjs
import assert from "node:assert/strict";
const { byDay, historyOf, HAPPENED, KIND_WORDS, KINDS, kindWord } = await import("../src/lib/happened.ts");

const now = Date.parse("2026-12-30T03:00:00Z");   // Dec 29, 9 PM in Huntsville
const none = { selling: true, closed: false, closedOn: null, updates: [], docs: [], steps: [], offers: [], showings: [], tours: [], form: null };
const of = (r) => historyOf({ ...none, ...r }, "Zack", now), said = (r) => of(r).map((e) => e.text);
assert.deepEqual(of({}), []);

// Newest first, whatever they are.
const mixed = of({
  updates: [{ body: " Two offers are in. ", posted_at: "2026-12-28T15:00:00Z" }, { body: "No day on this one", posted_at: null }, { body: "  ", posted_at: "2026-12-28T15:00:00Z" }],
  docs: [{ label: "Listing agreement", uploaded_at: "2026-12-20T15:00:00Z" }], showings: [{ at: "2026-12-29T20:00:00Z", comment: " Loved the yard. " }, { at: "2026-12-27T20:00:00Z", comment: null }],
});
assert.deepEqual(mixed.map((e) => e.kind), ["show", "news", "show", "doc"]);
assert.equal(mixed[1].text, "Two offers are in."); assert.equal(mixed[0].quote, "Loved the yard."); assert.equal("quote" in mixed[2], false);

// Nothing ahead of now, and nothing without a day.
assert.deepEqual(of({ showings: [{ at: "2026-12-31T20:00:00Z", comment: null }], selling: false, tours: [{ at: null, home: "1 Elm St" }, { at: "2027-01-02T16:00:00Z", home: "2 Elm St" }] }), []);
assert.deepEqual(of({ steps: [{ label: "Inspection", done: true, done_at: null }, { label: "Appraisal", done: false, done_at: "2026-12-01T00:00:00Z" }], offers: [{ price: 400000, status: "open", accepted_on: null, home: null }] }), []);
// The day it really happened wins over the day it was ticked.
assert.equal(of({ steps: [{ label: "Inspection", done: true, done_at: "2026-12-10T15:00:00Z", checked_at: "2026-12-20T15:00:00Z" }] })[0].at, "2026-12-10T15:00:00.000Z");
assert.equal(of({ steps: [{ label: "Inspection", done: true, done_at: null, checked_at: "2026-12-20T15:00:00Z" }] })[0].at, "2026-12-20T15:00:00.000Z");

// A day's papers are one entry. 11:30 PM in Huntsville is still that day, though it's the next one in London.
const papers = (n, at) => Array.from({ length: n }, (_, i) => ({ label: `Paper ${i + 1}`, uploaded_at: at }));
assert.deepEqual(said({ docs: papers(3, "2026-12-20T15:00:00Z") }), ["New in your documents: Paper 1, Paper 2, Paper 3"]);
assert.deepEqual(said({ docs: papers(9, "2026-12-20T15:00:00Z") }), ["New in your documents: Paper 1, Paper 2, Paper 3 and 6 more"]);
assert.equal(of({ docs: [{ label: "A", uploaded_at: "2026-12-21T05:30:00Z" }, { label: "B", uploaded_at: "2026-12-20T15:00:00Z" }, { label: "C", uploaded_at: "2026-12-21T15:00:00Z" }] }).length, 2);

// Offers from both sides, with and without a price. An acceptance has a day and no time.
const offer = { price: 425000, status: "approved", accepted_on: "2026-12-22", added_at: "2026-12-21T15:00:00Z", home: null };
assert.deepEqual(said({ offers: [offer] }), ["You accepted the offer of $425,000", "Zack added an offer of $425,000"]);
assert.deepEqual(of({ offers: [offer] }).map((e) => e.timed), [false, true]);
assert.deepEqual(said({ offers: [{ ...offer, price: null }] }), ["You accepted an offer", "Zack added an offer"]);
assert.deepEqual(said({ selling: false, offers: [{ ...offer, home: "12 Main St" }] }), ["The seller accepted your offer of $425,000 on 12 Main St", "Zack added your offer of $425,000 on 12 Main St"]);
assert.deepEqual(said({ selling: false, offers: [{ ...offer, price: null }] }), ["The seller accepted your offer on a home", "Zack added your offer on a home"]);
assert.deepEqual(said({ offers: [{ ...offer, status: "open" }] }), ["Zack added an offer of $425,000"]);
assert.equal(of({ offers: [{ ...offer, accepted_on: "2026-12-29" }] }).length, 2, "accepted today counts today");
assert.equal(of({ offers: [{ ...offer, accepted_on: "2026-12-30" }] }).length, 1, "tomorrow's day hasn't happened");

// After closing: its own line, and nothing leads to a screen that's gone.
const over = of({ closed: true, closedOn: "2026-12-23", offers: [offer], showings: [{ at: "2026-12-01T20:00:00Z", comment: null }] });
assert.equal(over[0].text, "Your sale closed"); assert.ok(over.every((e) => !e.goes));
assert.deepEqual(said({ selling: false, form: { kind: "buy", sentAt: "2026-12-20T15:00:00Z" } }), ["Your home wish list went to Zack"]);

// Days, in Huntsville.
const days = byDay(mixed); assert.deepEqual(days.map((d) => d.day), ["2026-12-29", "2026-12-28", "2026-12-27", "2026-12-20"]);
assert.equal(days.flatMap((d) => d.items).length, mixed.length);

assert.deepEqual([...KINDS].sort(), ["doc", "news", "offer", "show", "step", "you"]);
assert.equal(kindWord("show", "many", false), "Tours"); assert.equal(kindWord("show", "tag", true), "Showing");
const words = JSON.stringify([HAPPENED, KIND_WORDS]);
assert.ok(!/—|!|Zack|256|Capstone|%|percent/.test(words), "house rules on wording");
for (const [l] of [[mixed], [over]]) for (const e of l) assert.ok(!/[{}]/.test(e.text), e.text);
console.log("Everything that's happened: all checks pass");
