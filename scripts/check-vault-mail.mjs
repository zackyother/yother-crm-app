// Checks vault filing against a pretend inbox, database and file store: node scripts/check-vault-mail.mjs
// Nothing here touches the network or real data.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    return next(spec.startsWith("@/") ? pathToFileURL(new URL(spec.slice(2) + ".ts", src).pathname).href : spec, ctx);
  },
});
process.env.GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_SECRET = "x";
const { runVaultCheck } = await import("../src/lib/vault-mail.ts");
const R = await import("../src/lib/vault-rules.ts");

const ME = "owner@gmail.com", VAULT = "vault@gmail.com", DOTLOOP = "hit-reply@dotloop.com";
const PASS = "mx.google.com; dkim=pass header.i=@gmail.com header.s=20230601 header.b=abc; spf=pass (google.com: domain of owner@gmail.com designates 1.2.3.4 as permitted sender) smtp.mailfrom=owner@gmail.com; dmarc=pass (p=NONE sp=QUARANTINE dis=NONE) header.from=gmail.com";
const PDF = Buffer.from("%PDF-1.7\nhello");
const deal = (id, kind, address, status = "active", created_at = "2026-01-01") => ({ id, kind, address, status, created_at });
const DEALS = [
  deal("paca", "buy", "215 Paca Ln, Huntsville, AL 35811"),
  deal("cotton-s", "sell", "109 Cotton Seed Court, New Market, AL"), deal("cotton-b", "buy", "109 Cotton Seed Court, New Market, AL"),
  deal("birch", "sell", "106 Birch Falls Drive, Hazel Green, AL"), deal("valley", "buy", "314 W Valley Way, Huntsville, AL"),
  deal("m1", "sell", "5013 Montauk Trail SE", "closed"), deal("m2", "sell", "5013 Montauk Trail SE", "closed"),
  deal("gone", "buy", "9 Dropped Rd", "cancelled"), deal("next", "buy", "Next home (search in progress)"),
];

// A stand-in for the few Supabase calls the filing code makes.
function fakeDb(tables) {
  const files = new Map();
  const from = (t) => {
    const rows = (tables[t] ??= []);
    const f = []; let op = "select", val, key;
    const hit = () => rows.filter((r) => f.every((x) => x(r)));
    const run = () => {
      if (op === "insert") rows.push({ ...val });
      if (op === "upsert") { const o = rows.find((r) => r[key] === val[key]); if (o) Object.assign(o, val); else rows.push({ ...val }); }
      if (op === "update") hit().forEach((r) => Object.assign(r, val));
      if (op === "delete") for (const r of hit()) rows.splice(rows.indexOf(r), 1);
      return { data: hit().map((r) => ({ ...r })), error: null };
    };
    const q = {
      select: () => q, eq: (k, v) => (f.push((r) => r[k] === v), q), in: (k, v) => (f.push((r) => v.includes(r[k])), q),
      insert: (v) => ((op = "insert"), (val = v), q), update: (v) => ((op = "update"), (val = v), q), delete: () => ((op = "delete"), q),
      upsert: (v, o) => ((op = "upsert"), (val = v), (key = o.onConflict), q),
      maybeSingle: async () => ({ data: run().data[0] ?? null }), then: (ok, no) => Promise.resolve(run()).then(ok, no),
    };
    return q;
  };
  return { from, files, storage: { from: () => ({ upload: async (p, b) => (files.set(p, b), { error: null }), remove: async () => ({}) }) } };
}

let mails;
globalThis.fetch = async (url) => {
  const u = new URL(url), ok = (j) => ({ ok: true, status: 200, json: async () => j });
  if (u.hostname === "oauth2.googleapis.com") return ok({ access_token: "t" });
  const p = u.pathname.replace("/gmail/v1/users/me", "");
  if (p === "/messages") {
    const who = /from:(\S+)/.exec(u.searchParams.get("q"))[1];
    return ok({ messages: mails.filter((m) => String(m.from).includes(who)).map((m) => ({ id: m.id })) });
  }
  const [, , id, , att] = p.split("/"), m = mails.find((x) => x.id === id);
  if (att) return ok({ data: m.files[Number(att)][1].toString("base64url") });
  const H = (name, value) => (value == null ? [] : [value].flat().map((v) => ({ name, value: v })));
  return ok({ internalDate: "1798134744000", payload: {
    headers: [...H("Authentication-Results", m.auth ?? PASS), ...H("From", m.from), ...H("To", m.to ?? VAULT), ...H("Cc", m.cc), ...H("Subject", m.subject)],
    parts: [{ mimeType: "text/plain", body: { data: Buffer.from(m.body ?? "").toString("base64url") } },
      ...m.files.map(([filename, b], i) => ({ filename, mimeType: "application/octet-stream", body: { attachmentId: String(i), size: b.length } }))],
  } });
};

let n = 0;
async function run(mail, { docs = [], own = ME, again = false } = {}) {
  const list = [mail].flat().map((m) => ({ id: `m${++n}`, from: `Owner Name <${ME}>`, subject: "", files: [["Paper.pdf", PDF]], ...m }));
  mails = list;
  const t = { deals: DEALS.map((d) => ({ ...d })), deal_documents: docs.map((d) => ({ status: "ready", visible_to_client: true, ...d })), vault_mail_items: [],
    vault_mail_settings: [{ id: 1, gmail_address: VAULT, allowed_sender: DOTLOOP, own_sender: own, refresh_token: "r" }] };
  const db = fakeDb(t);
  const out = await runVaultCheck(db);
  if (again) { const second = await runVaultCheck(db); assert.equal(second.filed, 0, "nothing files twice"); }
  const filed = t.deal_documents.filter((d) => d.storage_path);
  return { out, t, filed, where: filed.map((d) => d.deal_id).sort().join(","), notes: t.vault_mail_items.map((i) => `${i.status}: ${i.note}`), db };
}
const check = async (name, fn) => { await fn(); console.log("ok  ", name); };
const waits = (r) => { assert.equal(r.filed.length, 0); assert.equal(r.notes.length > 0, true); };

await check("a forwarded signed package files and replaces the unsigned contract", async () => {
  const big = Buffer.concat([PDF, Buffer.alloc(5_964_461 - PDF.length)]);
  const r = await run({ subject: "Fwd: Loan Number: 222 228324 215 PACA LN, Huntsville, AL 35811 02/12/2027 Workman", files: [["ExecutedContractPackage-1.7.1.pdf", big]] },
    { again: true, docs: [{ id: "a", deal_id: "paca", label: "VA Sales Purchase Agreement" }, { id: "b", deal_id: "paca", label: "Exclusive Buyer Agency Agreement" }, { id: "c", deal_id: "birch", label: "Financed Sales Contract" }] });
  assert.equal(r.where, "paca");
  const [d] = r.filed;
  assert.deepEqual([d.label, d.size_bytes, d.visible_to_client, d.content_type, d.category], ["VA Sales Purchase Agreement (signed)", 5_964_461, true, "application/pdf", "Contract"]);
  const by = Object.fromEntries(r.t.deal_documents.map((x) => [x.id, x]));
  assert.deepEqual([by.a.label, by.a.visible_to_client], ["VA Sales Purchase Agreement (earlier version)", false]);
  assert.equal(by.b.visible_to_client && by.c.visible_to_client, true);
});
await check("address in the text only", async () => assert.equal((await run({ subject: "docs", body: "For 314 West Valley Way please" })).where, "valley"));
await check("off until own_sender is set", async () => assert.equal((await run({ subject: "215 Paca Ln" }, { own: null })).filed.length, 0));

const forged = {
  "someone else's Gmail with Zack's address as the name": { from: `"<${ME}>" <evil@gmail.com>` },
  "the same without quotes": { from: `<${ME}> <evil@gmail.com>` },
  "two From lines": { from: [`<${ME}>`, "<evil@gmail.com>"] },
  "no signature": { auth: "mx.google.com; spf=pass smtp.mailfrom=x@gmail.com; dmarc=fail header.from=gmail.com" },
  "signed by another domain": { auth: PASS.replace("header.i=@gmail.com", "header.i=@evil.com") },
  "look-alike domain": { auth: PASS.replaceAll("@gmail.com", "@gmail.com.evil.com") },
  "a made-up result under Google's": { auth: ["mx.google.com; dkim=fail; dmarc=fail header.from=gmail.com", PASS] },
  "a made-up result from another server": { auth: PASS.replace("mx.google.com", "mx.evil.com") },
  "a pass written into a quoted name": { auth: 'mx.google.com; spf=pass smtp.mailfrom="; dkim=pass header.i=@gmail.com; dmarc=pass header.from=gmail.com;"@evil.com; dmarc=fail header.from=gmail.com' },
  "no result at all": { auth: [] },
  "an old email of Zack's to someone else, passed along": { to: "someone@else.com" },
};
for (const [name, m] of Object.entries(forged)) await check(`refused: ${name}`, async () => { const r = await run({ subject: "215 Paca Ln", ...m }); waits(r); assert.match(r.notes[0], /^failed: Couldn't confirm/); });
await check("vault in Cc is fine", async () => assert.equal((await run({ subject: "215 Paca Ln", to: "x@y.com", cc: `Vault <${VAULT}>` })).where, "paca"));

for (const [name, m] of Object.entries({
  "no address": { subject: "Signed contract" }, "an address with no deal": { subject: "77 Nowhere Rd" }, "a different street, same number": { subject: "215 Pacatome Ln" },
  "a longer house number": { subject: "1215 Paca Ln" }, "half the street name": { subject: "106 Birch Hollow" },
  "two properties": { subject: "215 Paca Ln and 106 Birch Falls" }, "two deals on one side": { subject: "5013 Montauk Trail" }, "a cancelled deal": { subject: "9 Dropped Rd" },
  "buyer and seller both here, unclear paper": { subject: "109 Cotton Seed Ct", files: [["Scan0042.pdf", PDF]] },
})) await check(`waits: ${name}`, async () => { const r = await run({ files: [["Paper.pdf", PDF]], ...m }); waits(r); assert.match(r.notes[0], /^no_deal: \S/); });

await check("both sides: contract goes to both", async () => assert.equal((await run({ subject: "109 Cotton Seed", files: [["Signed_Sales_Contract.pdf", PDF]] })).where, "cotton-b,cotton-s"));
await check("both sides: net sheet stays with the seller", async () => assert.equal((await run({ subject: "109 Cotton Seed", files: [["Seller ECS.pdf", PDF]] })).where, "cotton-s"));
await check("both sides: subject says buyer", async () => assert.equal((await run({ subject: "109 Cotton Seed, buyer", files: [["Scan.pdf", PDF]] })).where, "cotton-b"));
await check("pictures and fake PDFs are left out", async () => {
  const r = await run({ subject: "215 Paca Ln", files: [["logo.png", PDF], ["Fake.pdf", Buffer.from("<html>")], ["Survey.pdf", PDF]] });
  assert.deepEqual(r.filed.map((d) => d.label), ["Survey"]);
});
await check("two sale contracts showing: neither is hidden", () => {
  const f = [{ label: "Financed Sales Contract", visible_to_client: true }, { label: "Cash Sales Contract", visible_to_client: true }];
  assert.deepEqual(R.replaceWithOwn("Executed Contract.pdf", f), { label: "Executed Contract", replaced: [] });
});
await check("a signed addendum or repair contract never hides the sale contract", () => {
  const f = [{ label: "Financed Sales Contract", visible_to_client: true }];
  for (const x of ["Signed Addendum to Contract.pdf", "Signed HVAC repair contract.pdf", "Executed Listing Agreement.pdf"]) assert.equal(R.replaceWithOwn(x, f).replaced.length, 0);
});
await check("Dotloop shares still file as before", async () => {
  const auth = "mx.google.com; dkim=pass header.i=@dotloop.com header.s=s; dmarc=pass header.from=dotloop.com";
  const r = await run({ from: `Zack via dotloop <${DOTLOOP}>`, auth, subject: "Please review 1 document for 109 Cotton Seed Court, New Market, AL", files: [["Financed Sales Contract.pdf", PDF]] },
    { docs: [{ id: "old", deal_id: "cotton-s", label: "Financed Sales Contract" }] });
  assert.equal(r.where, "cotton-b,cotton-s");
  assert.equal(r.t.deal_documents.find((d) => d.id === "old").visible_to_client, false);
  waits(await run({ from: `x <${DOTLOOP}>`, subject: "Please review 1 document for 215 Paca Ln" }));
});
console.log("All vault filing checks passed.");
