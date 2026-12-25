// Checks the listing description helpers (no network, no database):
//   node --experimental-strip-types scripts/check-listing-copy.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const src = new URL("../src/", import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => (spec.startsWith("@/") ? next(pathToFileURL(new URL(spec.slice(2) + ".ts", src).pathname).href, ctx) : next(spec, ctx)) });
const L = await import("../src/lib/listing-copy.ts");

// Suggestions: swap in place when the old words are there, else add at the end, and know when they're in.
const swap = { id: "t0", note: "n", words: "zoned for Sample Elementary", swap: "close to schools" };
assert.equal(L.applyTip("Big yard, Close to schools.", swap), "Big yard, zoned for Sample Elementary.");
assert.equal(L.applyTip("Big yard", { ...swap, swap: "", words: "Two-car garage." }), "Big yard. Two-car garage.");
assert.equal(L.applyTip("", { ...swap, swap: "", words: "Two-car garage." }), "Two-car garage.");
assert.ok(L.tipIsIn("has a two-car garage.", { ...swap, words: "Two-car garage" }));
assert.equal(L.cleanTips([{ note: "a", words: "b" }, { note: "only half" }, null, 5]).length, 1);
assert.equal(L.cleanTips("x").length, 0);

// The record: odd data never breaks a page, and an approval only counts at the price it was given for.
assert.deepEqual(L.readCopy(null), { draft: null, sent: null, agent: null, approved: null, ask: null, listing: null });
assert.equal(L.readCopy({ agent: "junk", approved: [] }).agent, null);
const c = L.readCopy({ agent: { text: "A", at: "2026-01-01" }, approved: { text: "A", at: "2026-01-02" }, ask: { at: "2026-01-03" }, listing: { text: "A", at: "2026-01-04", price: 389000 } });
assert.ok(L.listingApproved(c, 389000)); assert.ok(!L.listingApproved(c, 385000)); assert.ok(!L.listingApproved(c, null));
assert.ok(L.listingReady(c, 1)); assert.ok(!L.listingReady({ ...c, ask: null }, 1));
assert.equal(L.workingText(L.readCopy({ agent: { text: "A", at: "1" }, draft: { text: "mine", at: "2" } })), "mine");

// The head start uses only their answers.
const a = { beds: "4", fb: "2", hb: "1", sf: "2380", city: "Madison", sub: "Sample Oaks", garage: "2-car", feat: ["Fenced yard", "Deck / patio"], acres: "0.35", upd: "new roof 2023", ptype: "Single-family" };
assert.equal(L.starterFrom(a), "4 bedrooms, 2 full baths and 1 half bath, about 2,380 heated sq ft in Sample Oaks. Features include a 2-car garage, fenced yard and deck or patio. The lot is about 0.35 acres. Recent updates: new roof 2023.");
assert.equal(L.factLine(a), "4 bd · 2.5 ba · 2,380 sf");
assert.equal(L.starterFrom({}), ""); assert.equal(L.factLine({ ptype: "Land", acres: "3 acres" }), "3 acres");

// A second look, without crying wolf over trees and rooms.
const w = (t) => L.lookTwice(t).map((x) => x.words);
assert.deepEqual(w("Family room with mature trees in a single-family home. Primary bedroom on main."), []);
assert.deepEqual(w("Perfect for families, walking distance to church. Call 256-555-0100"), ["families", "church", "walking distance", "256-555-0100"]);
assert.ok(w("Great schools nearby").length);
console.log("listing copy checks passed");
