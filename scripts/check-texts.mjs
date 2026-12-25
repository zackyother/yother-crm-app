// Checks sending texts and who can sign in, against a pretend texting service and database:
// node scripts/check-texts.mjs. Nothing here touches the network or real data.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "twilio") return { url: "data:text/javascript,export default () => ({ messages: { create: (m) => globalThis.twilioSends(m) } })", shortCircuit: true };
    return next(spec.startsWith("@/") ? pathToFileURL(new URL(spec.slice(2) + ".ts", src).pathname).href : spec, ctx);
  },
});
delete process.env.NEXT_PUBLIC_STAGING; // the test site never sends, so check it as the live one
process.env.TWILIO_ACCOUNT_SID = process.env.TWILIO_AUTH_TOKEN = process.env.TWILIO_MESSAGING_SERVICE_SID = "x";
const { deliver } = await import("../src/lib/outbound.ts");
const { ensureClientLogin } = await import("../src/lib/client-logins.ts");
const { autoInviteOnOptIn } = await import("../src/lib/auto-invite.ts");

function fakeDb({ users = [], ...tables }) {
  const from = (t) => {
    const rows = (tables[t] ??= []), f = []; let op = "select", val;
    const run = () => {
      const hit = rows.filter((r) => f.every((x) => x(r)));
      if (op === "insert") rows.push({ ...val });
      if (op === "upsert") { const o = rows.find((r) => r.id === val.id); if (o) Object.assign(o, val); else rows.push({ ...val }); }
      if (op === "update") hit.forEach((r) => Object.assign(r, val));
      return { data: hit.map((r) => ({ ...r })), count: hit.length, error: null };
    };
    const q = {
      select: () => q, order: () => q, eq: (k, v) => (k.includes(".") || f.push((r) => r[k] === v), q), in: (k, v) => (f.push((r) => v.includes(r[k])), q),
      insert: (v) => ((op = "insert"), (val = v), q), update: (v) => ((op = "update"), (val = v), q), upsert: (v) => ((op = "upsert"), (val = v), q),
      maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }), then: (ok, no) => Promise.resolve(run()).then(ok, no),
    };
    return q;
  };
  const plain = (p) => p?.replace(/\D/g, "");
  const admin = {
    getUserById: async (id) => ({ data: { user: users.find((u) => u.id === id) ?? null }, error: null }),
    updateUserById: async (id, { phone, email }) => {
      if (phone && users.some((u) => u.id !== id && u.phone === plain(phone))) return { error: { message: "phone taken" } };
      Object.assign(users.find((u) => u.id === id), phone ? { phone: plain(phone) } : {}, email ? { email } : {}); return { error: null };
    },
    createUser: async ({ phone, email }) => { const user = { id: `new${users.length}`, phone: plain(phone), email }; users.push(user); return { data: { user }, error: null }; },
  };
  return { from, tables, users, auth: { admin }, rpc: async (_, { p_phone, p_email }) => ({ data: users.filter((u) => (p_phone && u.phone === plain(p_phone)) || (p_email && u.email === p_email)), error: null }) };
}
const check = async (name, fn) => { await fn(); console.log("ok  ", name); };
const Y = "2026-12-01T00:00:00Z";
const CARD = { id: "ann", name: "Ann Archer", phone: "256-555-0111", sms_opted_in_at: Y, sms_opted_out_at: null };
const opens = (db, phone) => { const u = db.users.find((x) => x.phone === phone); return (u && db.tables.profiles.find((p) => p.id === u.id)?.contact_id) ?? null; };

await check("a text the service refuses, or never answers, comes back as words, not a crash", async () => {
  for (const [err, words] of [[{ status: 400, code: 21610 }, /STOP/], [{ status: 400, code: 21614 }, /can't get texts/], [{ status: 500 }, /didn't go through/], [{ code: "ETIMEDOUT" }, /may or may not have gone out/]]) {
    globalThis.twilioSends = async () => { throw err; };
    const db = fakeDb({}), r = await deliver(db, CARD, "hi");
    assert.match(r.error, words); assert.equal(r.failed, true); assert.equal(db.tables.touches, undefined, "a text that didn't go isn't logged as a touch");
  }
});
await check("the automatic invite writes down that it didn't send", async () => {
  globalThis.twilioSends = async () => { throw { status: 500 }; };
  const db = fakeDb({ contacts: [{ ...CARD }], profiles: [] });
  await autoInviteOnOptIn(db, "ann");
  assert.deepEqual(db.tables.client_invites.map((i) => i.status), ["skipped"]);
});
await check("a new number on the card: the new one signs in, the old one stops, no second sign-in is made", async () => {
  for (const email of [null, "ann@x.invalid"]) {
    const db = fakeDb({ users: [{ id: "u1", phone: "12565550100", email: "ann@x.invalid" }], profiles: [{ id: "u1", role: "client", contact_id: "ann" }] });
    assert.deepEqual(await ensureClientLogin(db, "ann", "+12565550111", email), { userId: "u1" });
    assert.equal(opens(db, "12565550111"), "ann"); assert.equal(opens(db, "12565550100"), null); assert.equal(db.users.length, 1);
  }
});
await check("a number that signs in someone else is never taken over", async () => {
  const db = fakeDb({ users: [{ id: "u1", phone: "12565550100" }, { id: "u2", phone: "12565550111" }], profiles: [{ id: "u1", role: "client", contact_id: "ann" }, { id: "u2", role: "client", contact_id: "ben" }], contacts: [{ id: "ben", source: null }] });
  assert.match((await ensureClientLogin(db, "ann", "+12565550111", null)).error, /another contact/);
  assert.equal(opens(db, "12565550111"), "ben"); assert.equal(opens(db, "12565550100"), "ann");
  const zack = fakeDb({ users: [{ id: "z", phone: "12565550111" }], profiles: [{ id: "z", role: "agent", contact_id: null }] });
  assert.match((await ensureClientLogin(zack, "ann", "+12565550111", null)).error, /your own/);
});
await check("two sign-ins from before: only the card's number still opens the page", async () => {
  const db = fakeDb({ users: [{ id: "u1", phone: "12565550100" }, { id: "u2", phone: "12565550111" }, { id: "u3", email: "own@x.invalid" }], profiles: ["u1", "u2", "u3"].map((id) => ({ id, role: "client", contact_id: "ann" })) });
  assert.deepEqual(await ensureClientLogin(db, "ann", "+12565550111", null), { userId: "u2" });
  assert.equal(opens(db, "12565550111"), "ann"); assert.equal(opens(db, "12565550100"), null);
  assert.equal(db.tables.profiles.find((p) => p.id === "u3").contact_id, "ann", "the one they made with their own email stays");
});
await check("no change on the card, or a phone shared with someone on the invite: nothing moves", async () => {
  const db = fakeDb({ users: [{ id: "u1", phone: "12565550111", email: "own@x.invalid" }], profiles: [{ id: "u1", role: "client", contact_id: "ann" }] });
  await ensureClientLogin(db, "ann", "+12565550111", null); await ensureClientLogin(db, "ann", null, "ann@x.invalid");
  assert.deepEqual(db.users, [{ id: "u1", phone: "12565550111", email: "own@x.invalid" }]);
});
await check("a client already invited who says YES from a new number keeps their page", async () => {
  const db = fakeDb({ users: [{ id: "u1", phone: "12565550100" }], profiles: [{ id: "u1", role: "client", contact_id: "ann" }], contacts: [{ ...CARD }], client_invites: [{ contact_id: "ann", status: "sent" }] });
  globalThis.twilioSends = async () => assert.fail("no second invite");
  assert.equal(await autoInviteOnOptIn(db, "ann"), "already invited"); assert.equal(opens(db, "12565550111"), "ann");
});
console.log("All text and sign-in checks passed.");
