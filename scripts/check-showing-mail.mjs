// Checks the ShowingTime reader against made-up emails and a pretend inbox and database:
// node scripts/check-showing-mail.mjs. Nothing here touches the network or real data.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    return next(spec.startsWith("@/") ? pathToFileURL(new URL(spec.slice(2) + ".ts", src).pathname).href : spec, ctx);
  },
});
const { readShowingMail, mayBePrivate } = await import("../src/lib/showing-rules.ts");
const { runShowingCheck } = await import("../src/lib/showing-mail.ts");

const HOME = "123 MAPLE RIDGE DRIVE", LINK = "https://showingti.me/secret-sign-in";
// Same shape as the real thing: tables, encoded apostrophes, sign-in links, the number in the last line.
const mail = ({ word = "Showing Confirmed", when = [["Tuesday, December 15, 2026", "4:45 PM - 5:45 PM"]], code = "LA BSQ CONF 900000001", questions = "", agent = "Sample Agent", mls = "S22000" } = {}) =>
  `<!-- <b>x</b> --><head><title></title><style>a{color:red}</style></head><table><tr><td><b>${word}</b></td></tr>
  <tr><td><a href="${LINK}"><b>${HOME}</b><br>HUNTSVILLE, 35801<br>$420,000 | ACTIVE | ID# ${mls}</a></td></tr>${questions}
  <tr><td>Appointment Details</td></tr>${when.map(([d, t]) => `<tr><td>Showing</td><td>${d}</td><td>${t}</td></tr>`).join("")}
  <tr><td>Buyer&#x27;s Agent Details</td></tr><tr><td>${agent}</td></tr><tr><td>Sample Realty</td></tr><tr><td>(256) 555-0100</td></tr><tr><td>agent@sample.invalid</td></tr>
  <tr><td>${code}</td></tr></table>`;
const form = (comment, rest = "") => `<p>1. Is your client interested in this listing?</p><b>Maybe</b><p>2. Please rate your overall experience at this showing.</p><b>Good</b>
  <p>3. Your (and your client&#x27;s) opinion of the price:</p><b>Too high</b><p>4. Please rate this listing (5=Best; 1=Worst):</p><b>4</b>${rest}<p>5. COMMENTS / RECOMMENDATIONS:</p><b>${comment}</b><a href="${LINK}">Publish to Seller</a>`;
const S = (verb, when = " Tue, 12/15 4:45 PM") => `SHOWING ${verb} | ${HOME}, HUNTSVILLE 35801${when}`;
const FB = `FEEDBACK RECEIVED | ${HOME}, HUNTSVILLE 35801`;
const check = async (name, fn) => { await fn(); console.log("ok  ", name); };

await check("a confirmed showing", () => {
  const { ok } = readShowingMail(S("CONFIRMED"), mail());
  assert.deepEqual(ok, { event: "confirmed", appt: "900000001", mls: "S22000", address: `${HOME}, HUNTSVILLE 35801`, starts: "2026-12-15T22:45:00.000Z", ends: "2026-12-15T23:45:00.000Z", agent: "Sample Agent", office: "Sample Realty", feedback: null });
});
await check("summer time, midday and a double space in the subject", () => {
  const { ok } = readShowingMail("SHOWING  CANCELLED | 123 MAPLE RIDGE DRIVE, HUNTSVILLE 35801 Sun, 8/16 12:00 PM", mail({ when: [["Sunday, August 16, 2026", "12:00 PM - 12:30 PM"]], code: "LA BSQ XLD 900000001" }));
  assert.equal(ok.event, "cancelled"); assert.equal(ok.starts, "2026-08-16T17:00:00.000Z");
});
await check("a reschedule takes the new time, not the old one", () => {
  const { ok } = readShowingMail(S("RESCHEDULED"), mail({ when: [["Tuesday, December 15, 2026", "4:45 PM - 5:45 PM"], ["Tuesday, December 15, 2026", "5:15 PM - 6:15 PM"]] }));
  assert.equal(ok.event, "rescheduled"); assert.equal(ok.starts, "2026-12-15T22:45:00.000Z");
});
await check("feedback, with the comment's own numbering, entities and links handled", () => {
  const { ok } = readShowingMail(FB, mail({ when: [["Tue, December 15, 2026", "4:45 PM - 5:45 PM"]], code: "LA FB REC 900000001", questions: form(`Loved it &amp; the yard.<br>2. Kitchen didn&#x27;t fit. See ${LINK}`) }));
  assert.deepEqual(ok.feedback, { interest: "Maybe", experience: "Good", price: "Too high", rating: 4, comment: "Loved it & the yard.\n2. Kitchen didn't fit. See" });
  assert.equal(ok.event, "feedback"); assert.equal(JSON.stringify(ok).includes("showingti"), false);
});
await check("feedback with no comment, and a question we don't know", () => {
  const { ok } = readShowingMail(FB, mail({ questions: form("", "<p>9. How was parking?</p><b>Fine</b>") }));
  assert.equal(ok.feedback.comment, null); assert.equal(ok.feedback.rating, 4);
});
for (const s of ["YOUR SHOWING CONFIRMED | 1 Other St Tue, 12/15 4:45 PM", "FEEDBACK REQUESTED | 1 Other St", "APPRAISAL CONFIRMED | 1 Other St Tue, 12/15 4:45 PM", "AGENT PREVIEW CONFIRMED | 1 Other St Tue, 12/15 4:45 PM", "PHOTOGRAPHY APPOINTMENT CONFIRMED | 1 Other St Tue, 12/15 4:45 PM"])
  await check(`left out: ${s.split(" |")[0]}`, () => assert.ok(readShowingMail(s, mail()).skip));
await check("a time that doesn't match the subject is never guessed", () => assert.match(readShowingMail(S("CONFIRMED", " Tue, 12/15 9:00 AM"), mail()).problem, /different times/));
await check("no appointment number, no guess", () => assert.match(readShowingMail(S("CONFIRMED"), mail({ code: "thanks" })).problem, /appointment number/));
await check("private details get a second look", () => {
  for (const c of ["my client uses a wheelchair", "They have two kids", "call me at 256-555-0100", "They can't afford it"]) assert.equal(mayBePrivate(c), true, c);
  for (const c of ["The kitchen was smaller than they hoped", "Loved the family room and white cabinets", null]) assert.equal(mayBePrivate(c), false, String(c));
});

// The inbox pass.
const FROM = "callcenter@showingtime.com";
const AUTH = "mx.google.com; dkim=pass header.i=@showingtime.com header.s=s1; dmarc=pass (p=NONE) header.from=showingtime.com";
function setup(mails, sales, rows = []) {
  const events = [];
  const db = {
    from: (t) => {
      const q = { select: () => q, eq: () => q, in: () => q, upsert: async (v) => { const o = rows.find((r) => r.message_id === v.message_id); if (o) Object.assign(o, v); else rows.push(v); return { error: null }; },
        then: (ok, no) => Promise.resolve({ data: t === "deals" ? sales : rows.map((r) => ({ ...r })), error: null }).then(ok, no) };
      return q;
    },
    rpc: async (_, a) => { const hit = sales.some((s) => s.mls_number === a.p_mls); if (hit) events.push(a); return { data: { status: hit ? "saved" : "no_deal" }, error: null }; },
  };
  let reads = 0;
  const gmail = async (path) => {
    if (path.startsWith("/messages?")) return { messages: mails.map((m) => ({ id: m.id })) };
    reads++;
    const m = mails.find((x) => path.includes(`/${x.id}?`));
    return { internalDate: String(m.at), payload: { mimeType: "text/html", body: { data: Buffer.from(m.html).toString("base64url") }, headers: [{ name: "From", value: m.from ?? `"noreply" <${FROM}>` }, { name: "Subject", value: m.subject }, { name: "Authentication-Results", value: m.auth ?? AUTH }] } };
  };
  return { db, gmail, rows, events, reads: () => reads };
}
const later = Date.now() + 60000;
await check("oldest first, each email read once", async () => {
  const x = setup([{ id: "b", at: 2, subject: S("CANCELLED"), html: mail() }, { id: "a", at: 1, subject: S("CONFIRMED"), html: mail() }], [{ mls_number: "S22000", address: HOME }]);
  await runShowingCheck(x.db, FROM, x.gmail, later);
  assert.deepEqual(x.events.map((e) => e.p_event), ["confirmed", "cancelled"]);
  await runShowingCheck(x.db, FROM, x.gmail, later); assert.equal(x.reads(), 2);
});
await check("a home that isn't in the CRM waits, and comes in once it is", async () => {
  const sales = [], x = setup([{ id: "a", at: 1, subject: S("CONFIRMED"), html: mail() }], sales);
  assert.equal((await runShowingCheck(x.db, FROM, x.gmail, later)).waiting, 1);
  await runShowingCheck(x.db, FROM, x.gmail, later); assert.equal(x.reads(), 1);
  sales.push({ mls_number: "S22000", address: HOME });
  assert.equal((await runShowingCheck(x.db, FROM, x.gmail, later)).saved, 1);
  assert.equal(JSON.stringify(x.rows).includes("Sample Agent"), false);
});
for (const [name, m] of Object.entries({ "a look-alike sender": { from: `"${FROM}" <x@evil.invalid>` }, "no proof of who sent it": { auth: "mx.google.com; dkim=none; dmarc=fail header.from=showingtime.com" } }))
  await check(`refused: ${name}`, async () => { const x = setup([{ id: "a", at: 1, subject: S("CONFIRMED"), html: mail(), ...m }], [{ mls_number: "S22000", address: HOME }]); assert.equal((await runShowingCheck(x.db, FROM, x.gmail, later)).failed, 1); assert.equal(x.events.length, 0); });
await check("off until it's switched on", async () => assert.equal(await runShowingCheck(null, null, null, later), null));
