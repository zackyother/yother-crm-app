// Checks which earlier updates a client sees, the days beside them, and the wiring warning (no network):
//   node --experimental-strip-types scripts/check-updates.mjs
import assert from "node:assert/strict";
const { earlierUpdates, postedOn, UPDATES, WIRE } = await import("../src/lib/updates.ts");
const { findAnswer } = await import("../src/lib/answers.ts");

const u = (id, body) => ({ id, body, posted_at: null });
const rows = [u("3", "Third"), u("2", "Second"), u("1", "First")];
const ids = (r) => r.map((x) => x.id).join("");
// The one on top of the page isn't repeated under it. Anything else is kept.
assert.equal(ids(earlierUpdates(rows, "Third")), "21");
assert.equal(ids(earlierUpdates(rows, " Third \n")), "21");
assert.equal(ids(earlierUpdates(rows, null)), "321");          // taken down: the others stay
assert.equal(ids(earlierUpdates(rows, "Something the history missed")), "321");
assert.equal(ids(earlierUpdates([u("2", "Same"), u("1", "Same")], "Same")), "1");
assert.deepEqual(earlierUpdates([], "Third"), []);

// Huntsville days, including late at night when it's already tomorrow in the database.
const now = new Date("2026-12-29T03:30:00Z");                  // Mon, Dec 28, 9:30 PM in Huntsville
assert.equal(postedOn("2026-12-28T14:00:00Z", now), "Today");
assert.equal(postedOn("2026-12-28T05:30:00Z", now), "Yesterday");
assert.equal(postedOn("2026-12-18T18:00:00Z", now), "Fri, Dec 18");
assert.equal(postedOn("2025-12-18T18:00:00Z", now), "Thu, Dec 18, 2025");
assert.equal(postedOn(null, now), null);                       // no day known, no day shown

// The warning reads right, leads to a real answer, and follows the writing rules.
assert.ok(findAnswer(WIRE.answer), "the wiring answer is gone from answers.ts");
for (const line of [WIRE.buy.title, WIRE.buy.body, WIRE.sell.title, WIRE.sell.body, WIRE.ask, ...Object.values(UPDATES)]) {
  assert.ok(!/[\u2014!%]|Zack/.test(line), line);
}
console.log("Updates and wiring warning: all checks passed.");
