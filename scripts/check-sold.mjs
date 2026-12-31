// Checks the seller's wrap-up: who can open it, which paper is the closing statement, the days
// and the words (no network, no database):
//   node --experimental-strip-types scripts/check-sold.mjs
import assert from "node:assert/strict";
const S = await import("../src/lib/sold.ts");
const { findAnswer } = await import("../src/lib/answers.ts");
const T = "2026-12-30";

// A seller under contract or closed. Not a buyer, not a listing still for sale, not a cancelled sale.
assert.deepEqual([["sell", "active", 3], ["sell", "active", 6], ["sell", "closed", 6], ["sell", "closed", 1]].map(([kind, status, stage]) => S.wrapOpen({ kind, status, stage })), [true, true, true, true]);
assert.deepEqual([["buy", "closed", 6], ["buy", "active", 4], ["sell", "active", 2], ["sell", "cancelled", 6]].map(([kind, status, stage]) => S.wrapOpen({ kind, status, stage })), [false, false, false, false]);

// The first weeks. No date in counts as just closed.
assert.deepEqual([null, "2026-12-30", "2026-11-15", "2026-11-14", "2025-12-30"].map((d) => S.justClosed(d, T)), [true, true, true, false, false]);
assert.deepEqual([null, "2026-07-03", "2026-07-02"].map((d) => S.stillMoving(d, T)), [true, true, false]);
assert.equal(S.niceDay("2026-12-17", T), "Thu, Dec 17"); assert.equal(S.niceDay("2027-01-15", T), "Fri, Jan 15, 2027");

// The final statement, and nothing that only looks like it.
const pick = (...labels) => S.closingStatement(labels.map((label) => ({ label })))?.label ?? null;
assert.equal(pick("Deed", "ALTA Settlement Statement - Seller"), "ALTA Settlement Statement - Seller");
assert.equal(pick("Final closing statement", "Closing Statement old"), "Final closing statement");
for (const no of ["Estimated closing statement", "Buyer's settlement statement", "Preliminary Settlement Statement", "ALTA survey", "Closing disclosure", "Listing agreement", "Statement of condition"]) assert.equal(pick(no), null, no);

// The closing company by name, a name with a $ in it included, and plain words without one.
assert.equal(S.wrapWords("{Closer} pays. Call {closer}.", "South Oak Title"), "South Oak Title pays. Call South Oak Title.");
assert.equal(S.wrapWords("{Closer} pays. Call {closer}.", "  "), "The closing company pays. Call the closing company.");
assert.equal(S.wrapWords("Call {closer}.", "A$& Title"), "Call A$& Title.");

// The agent took the new-address box off (Dec 31): the page asks for nothing.
assert.ok(!Object.values(S.SOLD).some((l) => /your new address|reach you/i.test(l)));

// Words: no fees, no long dashes, no stray blanks to fill in, and every "i" has its answer. Land has no move.
const lines = [...Object.values(S.SOLD), ...S.MOVING.map((m) => m.text), ...S.MOVING_LAND.map((m) => m.text)];
for (const l of lines) { assert.ok(!/[\u2013\u2014%]/.test(l), l); for (const [, k] of l.matchAll(/\{(\w+)\}/g)) assert.ok(["agent", "phone", "closer", "Closer", "date", "price", "n", "all"].includes(k), l); }
for (const id of ["proceeds", "closing-statement", "market-numbers", "wire-fraud", ...S.MOVING.flatMap((m) => m.tip ?? [])]) assert.ok(findAnswer(id), id);
assert.ok(!S.MOVING_LAND.some((m) => /\b(home|house|garage|meter)/i.test(m.text)));
assert.equal(new Set(S.MOVING.map((m) => m.id)).size, S.MOVING.length);
console.log("sold: all checks pass");
