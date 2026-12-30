// Checks comparing saved homes (no network, no database):
//   node --experimental-strip-types scripts/check-compare.mjs
import assert from "node:assert/strict";
const { afterTap, chosen, COMPARE, factRows, fitOf } = await import("../src/lib/compare.ts");

const h = (x) => ({ listing_key: "K", standard_status: "Active", list_price: 300000, city: "Madison", subdivision_name: "Oak Grove", postal_code: "35758", unparsed_address: "1 Elm St", bedrooms_total: 3, bathrooms_total_integer: 2, living_area: 1500, lot_size_acres: 0.25, year_built: 2001, home_type: "house", days_on_market: 5, ...x });
const row = (homes, label) => factRows(homes).find((r) => r.label === label);

// The facts, and which one leads.
const a = h({}), b = h({ list_price: 350000, living_area: 2000, bedrooms_total: 4, lot_size_acres: 1, days_on_market: 1 });
assert.deepEqual(row([a, b], "List price").values, ["$300,000", "$350,000"]); assert.deepEqual(row([a, b], "List price").lead, [true, false]);
assert.deepEqual(row([a, b], "Price per sq ft").values, ["$200", "$175"]); assert.deepEqual(row([a, b], "Price per sq ft").lead, [false, true]);
assert.deepEqual(row([a, b], "Square feet").values, ["1,500", "2,000"]);
assert.deepEqual(row([a, b], "Lot").values, ["0.25 acres", "1 acre"]); assert.deepEqual(row([a, b], "Time on market").values, ["5 days", "1 day"]);
// All the same: nobody leads. Two tie for the best of three: both do.
assert.deepEqual(row([a, b], "Bathrooms").lead, [false, false]);
assert.deepEqual(row([a, b, b], "Bedrooms").lead, [false, true, true]);
// A missing number never makes another home look best, and never shows as a zero.
assert.deepEqual(row([a, h({ list_price: null })], "List price"), { label: "List price", values: ["$300,000", null], tag: "Lowest price", lead: [false, false] });
assert.equal(row([h({ living_area: 0 }), b], "Square feet").values[0], null); assert.equal(row([h({ living_area: 0 }), b], "Price per sq ft").values[0], null);
// A fact neither has is left out. Land has no rooms.
assert.equal(row([h({ year_built: null }), h({ year_built: null })], "Year built"), undefined);
const land = h({ home_type: "land", bedrooms_total: 0, living_area: 900 });
assert.equal(row([land, land], "Bedrooms"), undefined); assert.equal(row([land, a], "Price per sq ft").values[0], null);
assert.equal(row([h({ standard_status: "Coming Soon" }), h({ days_on_market: 0 })], "Time on market").values.join(), "Coming soon,New today");

// Their own search. "The listing doesn't say" isn't a miss.
const fit = (x, w, p = []) => fitOf(h(x), w, p).map((f) => `${f.label}:${f.ok}`);
assert.deepEqual(fit({}, {}), []);
assert.deepEqual(fit({}, { minPrice: 250000, maxPrice: 299999, beds: 3, baths: 3 }), ["Price range:false", "3+ beds:true", "3+ baths:false"]);
assert.deepEqual(fit({ bedrooms_total: null, year_built: null }, { beds: 3, minYear: 2000 }), ["3+ beds:null", "Built 2000 or later:null"]);
assert.deepEqual(fit({}, {}, ["harvest", "madison"]), ["Area:true"]); assert.deepEqual(fit({}, {}, ["oak grove"]), ["Area:true"]); assert.deepEqual(fit({}, {}, ["Athens"]), ["Area:false"]);
assert.deepEqual(fit({}, { types: ["condo"], minSqft: 1200, minLot: 1 }), ["Home type:false", "1,200+ sq ft:true", "1+ acres:false"]);

// Which homes, and what a tap does. Never fewer than two, never more than three, never one they didn't save.
assert.deepEqual(chosen(["a", "b", "c", "d"], undefined), ["a", "b", "c"]); assert.deepEqual(chosen(["a", "b", "c", "d"], "d,b"), ["d", "b"]);
assert.deepEqual(chosen(["a", "b", "c", "d"], "d,x,d"), ["a", "b", "c"]); assert.deepEqual(chosen(["a", "b", "c", "d", "e"], "e,d,c,b"), ["e", "d", "c"]); assert.deepEqual(chosen(["a"], "a,b"), ["a"]);
assert.deepEqual(afterTap(["a", "b"], "c"), ["a", "b", "c"]); assert.deepEqual(afterTap(["a", "b", "c"], "d"), ["a", "b", "d"]); assert.deepEqual(afterTap(["a", "b", "c"], "b"), ["a", "c"]); assert.equal(afterTap(["a", "b"], "b"), null);

const words = JSON.stringify(COMPARE);
assert.ok(!/—|!|Zack|256|Capstone|%|percent|\b(he|she|him|her)\b/i.test(words), "house rules on wording");
console.log("Compare saved homes: all checks pass");
