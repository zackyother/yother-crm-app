// Checks the numbers on a seller's "Your listing at a glance" and the day by day views (no network):
//   node --experimental-strip-types scripts/check-glance.mjs
import assert from "node:assert/strict";
const { listingTiles, marketDays, GLANCE } = await import("../src/lib/glance.ts");
const { summarizeReach, weekByDay } = await import("../src/lib/reach.ts");

const day = (n) => new Date(Date.UTC(2026, 11, 20 + n)).toISOString().slice(0, 10);
const row = (n, views, saves = null, source = "Zillow") => ({ stat_date: day(n), source, views, saves, shares: null, origin: "email" });
const tile = (tiles, key) => tiles.find((t) => t.key === key);
const none = { past: [], next: [] };

// Everything in: totals up top, this week below.
const two = [...Array(14)].map((_, i) => row(i - 13, i < 7 ? 100 : 118, 1));
let t = listingTiles({ reach: summarizeReach(two), showings: { past: [1, 2], next: [1] }, offers: [{ status: "open" }, { status: "open" }, { status: "declined" }] });
assert.deepEqual(t.map((x) => x.key), ["views", "saves", "showings", "offers"]);
assert.equal(tile(t, "views").value, 1526); assert.equal(tile(t, "views").sub, "Up 18% from last week"); assert.equal(tile(t, "views").tone, "ok");
assert.equal(tile(t, "saves").sub, "7 this week"); assert.equal(tile(t, "showings").value, 2); assert.equal(tile(t, "showings").sub, "1 coming up");
assert.equal(tile(t, "offers").value, 2); assert.equal(tile(t, "offers").sub, GLANCE.offers2);   // a declined offer isn't counted

// Down, flat, and a first week with nothing to compare.
assert.equal(tile(listingTiles({ reach: summarizeReach(two.map((r, i) => ({ ...r, views: i < 7 ? 100 : 80 }))), showings: none, offers: [] }), "views").sub, "Down 20% from last week");
assert.equal(tile(listingTiles({ reach: summarizeReach(two.map((r) => ({ ...r, views: 100 }))), showings: none, offers: [] }), "views").sub, GLANCE.same);
assert.equal(tile(listingTiles({ reach: summarizeReach([row(0, 40), row(-1, 30)]), showings: none, offers: [] }), "views").sub, "70 this week");

// What we don't know is left out, never zero.
t = listingTiles({ reach: summarizeReach([row(0, 40)]), showings: none, offers: [] });
assert.deepEqual(t.map((x) => x.key), ["views", "showings", "offers"]);
assert.deepEqual(listingTiles({ reach: null, showings: none, offers: [] }).map((x) => x.key), ["showings", "offers"]);
assert.deepEqual(listingTiles({ reach: null, showings: null, offers: [{ status: "open" }] }), []);

// Where the offers stand.
const offer = (...s) => tile(listingTiles({ reach: null, showings: none, offers: s.map((status) => ({ status })) }), "offers");
assert.equal(offer().sub, GLANCE.noOffers); assert.equal(offer("open").sub, GLANCE.offer); assert.equal(offer("open").tone, "go");
assert.equal(offer("countered").sub, GLANCE.countered); assert.equal(offer("approved", "open").sub, GLANCE.accepted); assert.equal(offer("approved", "open").tone, "");

// Seven days ending on the newest one, sites added together. A day nobody reported isn't a zero.
const w = weekByDay([row(0, 10), row(0, 5, null, "Homes.com"), row(-1, 0), row(-3, 7), row(-9, 99)]);
assert.equal(w.length, 7); assert.equal(w[6].date, day(0)); assert.equal(w[6].label, "Sun"); assert.equal(w[6].views, 15);
assert.equal(w[5].views, 0); assert.equal(w[4].views, null); assert.equal(w[3].views, 7);
assert.deepEqual(weekByDay([row(0, 10), row(-1, 4)]), []); assert.deepEqual(weekByDay([]), []);

assert.equal(marketDays(null), null); assert.equal(marketDays(0), "New today"); assert.equal(marketDays(1), "1 day on market"); assert.equal(marketDays(22), "22 days on market");
for (const line of Object.values(GLANCE)) assert.ok(!/[\u2013\u2014!]/.test(line), line);
console.log("glance: all good");
