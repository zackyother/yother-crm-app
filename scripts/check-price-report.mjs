// Checks the price report helpers (no network, no database):
//   node --experimental-strip-types scripts/check-price-report.mjs
import assert from "node:assert/strict";
const P = await import("../src/lib/price-report.ts");
const { toursInBar } = await import("../src/lib/buying.ts");

// Prices as people type them. Shorthand isn't guessed at.
assert.equal(P.dollars("$399,000"), 399000); assert.equal(P.dollars(" 399000.4 "), 399000); assert.equal(P.dollars(399000), 399000);
for (const bad of ["399k", "", "-5", "1e6", null, undefined, {}, NaN, Infinity, "9999999999"]) assert.equal(P.dollars(bad), null, String(bad));

// A report needs a range the right way round and a price to pick. Odd data never breaks a page.
const full = { low: "389,000", high: "409,000", note: " Why ", sold: [{ place: "12 Main St", details: "4 bd", price: "396,500", on: "2026-11" }, { place: "", price: 1 }, { place: "x" }, { place: "Near", price: 5, on: "2026-13" }], options: [{ price: "409,000", costs: "28,000" }, { price: 389000, costs: "" }, { price: "399,000", costs: "500,000" }, { price: 1 }] };
const r = P.cleanReport(full);
assert.deepEqual(r.options, [{ price: 389000, costs: null }, { price: 399000, costs: null }, { price: 409000, costs: 28000 }]);
assert.deepEqual(r.sold, [{ place: "12 Main St", details: "4 bd", price: 396500, on: "2026-11" }, { place: "Near", details: "", price: 5, on: "" }]);
assert.equal(r.note, "Why");
for (const bad of [null, "x", [], {}, { ...full, low: 500000 }, { ...full, options: [] }, { ...full, high: "" }]) assert.equal(P.cleanReport(bad), null);
assert.equal(P.cleanReport({ ...full, sold: Array(20).fill(full.sold[0]) }).sold.length, P.MAX_SOLD);
assert.deepEqual(P.cleanReport(r), r);   // cleaning twice changes nothing
assert.deepEqual(P.readPriceReport(null), { report: null, pick: null, ask: null });
assert.equal(P.readPriceReport({ report: { low: 1 }, pick: "x", ask: [] }).report, null);

// No costs means no net. Never a net that equals the price.
assert.equal(P.netOf(r.options[2]), 381000); assert.equal(P.netOf(r.options[0]), null);
assert.equal(P.cleanReport({ ...full, options: [{ price: 400000, costs: 0 }] }).options[0].costs, null);

// Opens on what they picked, else the middle. The price is settled once it's on the deal.
const live = P.readPriceReport({ report: { ...r, at: "2026-12-27T00:00:00Z" } });
assert.equal(P.firstChoice(live).price, 399000);
const picked = P.readPriceReport({ report: { ...r, at: "a" }, pick: { price: 409000, at: "b", set: false } });
assert.equal(P.firstChoice(picked).price, 409000);
assert.ok(!P.priceIsSet(null, 409000)); assert.ok(!P.priceIsSet(live, 399000)); assert.ok(!P.priceIsSet(picked, 389000)); assert.ok(!P.priceIsSet(picked, null));
assert.ok(P.priceIsSet(picked, 409000)); assert.ok(P.priceIsSet({ ...picked, pick: { ...picked.pick, set: true } }, 405000));

assert.deepEqual(P.threeFrom(389000, 409000), [389000, 399000, 409000]); assert.deepEqual(P.threeFrom(389900, 390100), [389900, 390000, 390100]);
assert.deepEqual(P.threeFrom(400200, 400300), [400200, 400300]); assert.deepEqual(P.threeFrom(5, 5), [5]); assert.deepEqual(P.threeFrom(9, 5), []); assert.deepEqual(P.threeFrom(null, 5), []);
assert.equal(P.soldWhen("2026-11"), "Sold Nov 2026"); assert.equal(P.soldWhen(""), "Sold");

// House rules for the wording: no long dashes, no fee percentage, no name typed in.
assert.ok(!/[\u2013\u2014]|!|%|commission|Zack|Capstone/i.test(JSON.stringify([P.PRICE, P.PRICE_TIPS])));

// Tours sits in the bar only while a buyer is looking and has a home on the list.
const buy = { kind: "buy", status: "active", stage: 2 };
assert.ok(toursInBar(buy, 1)); assert.ok(!toursInBar(buy, 0)); assert.ok(!toursInBar({ ...buy, stage: 3 }, 1)); assert.ok(!toursInBar({ ...buy, kind: "sell" }, 1)); assert.ok(!toursInBar({ ...buy, status: "closed" }, 1)); assert.ok(!toursInBar(null, 1));
console.log("price report: all checks pass");
