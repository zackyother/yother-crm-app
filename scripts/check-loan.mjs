// Checks getting pre-approved: who can open it, what Home shows and when, the words, and that every small "i"
// on that page and after closing has an answer (no network, no database):
//   node --experimental-strip-types scripts/check-loan.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const L = await import("../src/lib/loan.ts");
const { ALL_ANSWERS, findAnswer } = await import("../src/lib/answers.ts");

// A buyer who's still looking. Not once a home is under contract, not a seller, not after closing.
const open = (kind, status, stage) => L.loanOpen({ kind, status, stage });
assert.deepEqual([open("buy", "active", 1), open("buy", "active", 2)], [true, true]);
assert.deepEqual([open("buy", "active", 3), open("sell", "active", 1), open("buy", "closed", 1), open("buy", "cancelled", 1)], [false, false, false, false]);

// The card on Home: only on the pre-approval step, gone once it's settled, a plain row for someone who has the letter.
const step = (label, done) => [{ label, done }];
assert.equal(L.loanCard("Pre-approval", [], null), "steps"); assert.equal(L.loanCard("Preapproval", [], "Not yet"), "steps");
assert.equal(L.loanCard("Pre-approval", [], "Yes"), "have"); assert.equal(L.loanCard("Pre-approval", [], "Paying cash"), null);
assert.equal(L.loanCard("Touring", [], null), null); assert.equal(L.loanCard(undefined, [], null), null);
assert.equal(L.loanCard("Pre-approval", step("Get pre-approved", true), "Yes"), null);
assert.equal(L.loanCard("Pre-approval", step("Proof of funds in", true), null), null);
assert.equal(L.loanCard("Pre-approval", step("Get pre-approved", false), null), "steps");
assert.equal(L.loanCard("Pre-approval", step("Wish list", true), null), "steps");

// Words: no long dashes, no lender, rate, percent or amount picked for them, nothing left to fill in but the agent's name.
const lines = [...Object.values(L.LOAN), ...L.LOAN_STEPS.flatMap((s) => [s.text, s.sub])];
for (const l of lines) { assert.ok(!/[\u2013\u2014%$!]/.test(l), l); for (const [, k] of l.matchAll(/\{(\w+)\}/g)) assert.equal(k, "agent", l); }

// Every "i" opens a real answer, and nothing in one reads like a list mark ("- ") in the small sheet.
const hub = readFileSync(new URL("../src/lib/hub.ts", import.meta.url), "utf8");   // its "@/" import keeps it from loading here
const tips = [...hub.matchAll(/\btip: "([\w-]+)"/g)].map((m) => m[1]), named = hub.slice(hub.indexOf("HUB_TIPS"));
assert.ok(tips.length > 10);
for (const id of tips) assert.ok(new RegExp(`(^|[\\s{,"])${id}"?: "`).test(named), `${id} has no name in HUB_TIPS`);
for (const id of [...tips, ...L.LOAN_STEPS.flatMap((s) => s.tip?.id ?? []), "listing-views", "hiring-a-pro"]) {
  const a = findAnswer(id); assert.ok(a, id);
  for (const l of a.short ?? a.a) assert.ok(!l.startsWith("- ") || id === "first-week", `${id}: ${l}`);
}
assert.equal(new Set(ALL_ANSWERS.map((a) => a.id)).size, ALL_ANSWERS.length);
for (const a of ALL_ANSWERS) for (const l of [a.q, ...a.a, ...(a.short ?? [])]) assert.ok(!/[\u2013\u2014]/.test(l), `${a.id}: ${l}`);
console.log("loan: all checks pass");
