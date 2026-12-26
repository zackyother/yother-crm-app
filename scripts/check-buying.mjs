// Checks the helpers behind a buyer's Tours and Your offers (no network, no database):
//   node --experimental-strip-types scripts/check-buying.mjs
import assert from "node:assert/strict";
const { homeOnOffer, sameHome, sortOffers, sortTours } = await import("../src/lib/buying.ts");
const { OFFER_STATE, OFFERS, TOURS, TERM_TIPS } = await import("../src/lib/buying-wording.ts");

// An address on the offer shows. The agent's own note never does, and a search has no address to fall back on.
assert.equal(homeOnOffer("12 Main St, Madison", "Next home (search in progress)"), "12 Main St, Madison");
assert.equal(homeOnOffer("Lot 4 Sample Rd", null), "Lot 4 Sample Rd");
assert.equal(homeOnOffer("221B Baker St", null), "221B Baker St");
assert.equal(homeOnOffer("12 Broadway, Athens", null), "12 Broadway, Athens");
assert.equal(homeOnOffer("Sample family, strong", "7 Cotton Test Ct, Huntsville"), "7 Cotton Test Ct, Huntsville");
for (const note of ["Sample family", "Offer 2", "1st try", "2 of 3?", "2 offers so far", "", null]) assert.equal(homeOnOffer(note, "Home search"), null, String(note));

// A photo goes on only when it's exactly that home.
const list = [{ address: "106 Birch Falls Dr, Huntsville" }, { address: "106 Birch Hollow Dr, Huntsville" }, { address: "9 Oak St, Madison" }, { address: "9 Oak St, Athens" }, { address: null }, { address: "5 Elm St" }, { address: null, listed: "8 Ash Ct, Madison" }];
const names = (t) => [t.address, t.listed];
assert.equal(sameHome("106 birch falls dr.,  Huntsville", list, names), list[0]);
assert.equal(sameHome("106 Birch Falls Dr", list, names), list[0]);
assert.equal(sameHome("106 Birch", list, names), null);
assert.equal(sameHome("9 Oak St", list, names), null);
assert.equal(sameHome("9 Oak St, Athens", list, names), list[3]);
assert.equal(sameHome("9 Oak St, Harvest", list, names), null);
assert.equal(sameHome("5 Elm St, Madison", list, names), list[5]);
assert.equal(sameHome("8 Ash Ct, Madison", list, names), list[6]);
assert.equal(sameHome(null, list, names), null);

// Soonest first, then no time yet, then the latest one behind them. Nothing is lost.
const at = (d) => new Date(Date.UTC(2027, 0, d)).toISOString(), now = Date.UTC(2027, 0, 10);
const t = sortTours([{ tour_at: at(20) }, { tour_at: null }, { tour_at: at(3) }, { tour_at: at(12) }, { tour_at: at(8) }], (x) => Date.parse(x) >= now);
assert.deepEqual(t.next.map((x) => x.tour_at), [at(12), at(20)]);
assert.deepEqual(t.past.map((x) => x.tour_at), [at(8), at(3)]);
assert.equal(t.open.length, 1);

const o = sortOffers(["open", "declined", "countered", "approved"].map((status) => ({ status })));
assert.deepEqual(o.live.map((x) => x.status), ["approved", "countered", "open"]);
assert.equal(o.past.length, 1);

// Every saved status has words, and the wording keeps the house rules: no long dashes, no fee talk, no name typed in.
assert.deepEqual(Object.keys(OFFER_STATE).sort(), ["approved", "countered", "declined", "open"]);
const words = JSON.stringify([OFFER_STATE, OFFERS, TOURS, TERM_TIPS]);
assert.ok(!/[\u2013\u2014]|!|%|commission|Zack|Capstone/i.test(words));
console.log("buying: all checks pass");
