// Checks the small "i"s from the contract to closing and while a home gets ready: which checklist step opens which
// answer, for the right side, never house advice on a lot, and that every "i" has an answer (no network, no database):
//   node --experimental-strip-types scripts/check-checklist.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
registerHooks({ resolve: (s, c, next) => next(s.startsWith("@/") ? new URL(`../src/${s.slice(2)}.ts`, import.meta.url).href : s, c) });
const { stepAnswer } = await import("../src/lib/checklist.ts");
const { ALL_ANSWERS, findAnswer } = await import("../src/lib/answers.ts");
const { SELL_STEPS, BUY_STEPS } = await import("../src/lib/forms.ts");

// [label, seller's, buyer's], with the names the console, the database and Zack's own deals really use.
const want = [
  ["Inspection", "inspection-ready", "home-inspection"], ["Inspection: Monday, Jan 4 at 9:00 AM", "inspection-ready", "home-inspection"],
  ["Give access for the buyer's inspection", "inspection-ready", "home-inspection"], ["Book your home inspection", "inspection-ready", "home-inspection"],
  ["Inspection period ends", "inspection-period", "inspection-period"], ["Termite inspection", null, null], ["Septic inspection", null, null], ["Re-inspection", null, null],
  ["Appraisal", "appraisal-ready", "appraisal"], ["Final walk-through", "walk-through-ready", "walk-through-check"], ["Final walkthrough", "walk-through-ready", "walk-through-check"],
  ["Final inspection before closing", "walk-through-ready", "walk-through-check"],
  ["Closing", "closing-day", "closing-day"], ["Closing at South Oak Title", "closing-day", "closing-day"], ["Sign at closing & get your keys", "closing-day", "closing-day"],
  ["Earnest money ($1,000)", "earnest-money", "earnest-money"], ["Earnest money to South Oak Title", "earnest-money", "earnest-money"],
  ["Loan application", null, "loan-on-track"], ["Finish your loan application", null, "loan-on-track"], ["Clear to close", null, "clear-to-close"],
  ["Get homeowners insurance", null, "home-insurance"], ["Title insurance", null, null], ["Review the closing disclosure", null, "closing-disclosure"],
  ["Send closing funds", null, "wire-fraud"], ["Respond to the repair request", null, null], ["Repair request due", null, null], ["Schedule agreed repairs", "agreed-repairs", null],
  ["Send your mortgage info to the closing attorney", "payoff", null], ["Move out and leave it clean", "leaving-the-home", null], ["Transfer or cancel utilities", "moving-mail-utilities", null],
  ["Review offers", "compare-offers", null], ["Get pre-approved", null, "pre-approval"],
  ["Contract signed", null, null], ["Offer accepted", null, null], ["The buyers' home sells", null, null], ["Tour homes", null, null], ["Photos and listing go live", null, null],
  ["Sign the listing agreement", null, null], ["Closing costs estimate", null, null], ["", null, null],
];
for (const [label, sell, buy] of want) { assert.equal(stepAnswer("sell", label), sell, `sell: ${label}`); assert.equal(stepAnswer("buy", label), buy, `buy: ${label}`); }

// A lot has no rooms, attic or keys: nothing written for a house shows there.
const house = /attic|faucet|appliance|garage|crawl space|light fixture|homeowners/i;
for (const [label] of want) for (const kind of ["sell", "buy"]) {
  const a = findAnswer(stepAnswer(kind, label, true) ?? "");
  if (a) assert.ok(!(a.short ?? a.a).some((l) => house.test(l)), `land, ${kind}: ${label} opens ${a.id}`);
}
assert.equal(stepAnswer("buy", "Closing", true), "closing-day");

// Every "i" opens a real answer that fits the small sheet, and Read more lands on the right topic.
const pages = ["page.tsx", "stage-cards.tsx", "price/page.tsx", "description/page.tsx"].map((f) => readFileSync(new URL(`../src/app/deal/${f}`, import.meta.url), "utf8")).join("\n");
const named = [...pages.matchAll(/AnswerTip id="([\w-]+)"/g), ...pages.matchAll(/\btip: "([\w-]+)"/g)].map((m) => m[1]);
assert.ok(named.includes("photo-day") && named.includes("pick-a-price") && named.includes("listing-words"), named.join());
const form = [...SELL_STEPS, ...BUY_STEPS].flatMap((s) => [s.tip, ...s.f.map((f) => f.tip)]).filter(Boolean);
for (const t of form) assert.equal(findAnswer(t.id)?.topic, t.topic, t.id);
for (const id of new Set([...named, ...want.flatMap(([, s, b]) => [s, b]).filter(Boolean), ...form.map((t) => t.id)])) {
  const a = findAnswer(id); assert.ok(a, id);
  const lines = a.short ?? a.a;
  assert.ok(lines.length <= 4 && lines.join(" ").length <= 620, `${id} is long for a small sheet: ${lines.join(" ").length}`);
  for (const l of lines) assert.ok(!l.startsWith("- "), `${id}: ${l}`);
}
assert.equal(new Set(ALL_ANSWERS.map((a) => a.id)).size, ALL_ANSWERS.length);
console.log("checklist: all checks pass");
