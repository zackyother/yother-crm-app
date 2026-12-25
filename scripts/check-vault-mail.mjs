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
      if (op === "insert") { if (val.item_key && rows.some((r) => r.item_key === val.item_key)) return { data: null, error: { code: "23505", message: "duplicate" } }; rows.push({ ...val }); }
      if (op === "upsert") { const o = rows.find((r) => r[key] === val[key]); if (o) Object.assign(o, val); else rows.push({ ...val }); }
      if (op === "update") hit().forEach((r) => Object.assign(r, val));
      if (op === "delete") for (const r of hit()) rows.splice(rows.indexOf(r), 1);
      return { data: hit().map((r) => ({ ...r })), error: null };
    };
    const q = {
      select: () => q, eq: (k, v) => (f.push((r) => r[k] === v), q), in: (k, v) => (f.push((r) => v.includes(r[k])), q),
      insert: (v) => ((op = "insert"), (val = v), q), update: (v) => ((op = "update"), (val = v), q), delete: () => ((op = "delete"), q),
      upsert: (v, o) => ((op = "upsert"), (val = v), (key = o.onConflict), q),
      order: () => q, range: (a, b) => ({ then: (ok, no) => Promise.resolve(run()).then((x) => ({ ...x, data: x.data.slice(a, b + 1) })).then(ok, no) }),
      maybeSingle: async () => ({ data: run().data[0] ?? null }), then: (ok, no) => Promise.resolve(run()).then(ok, no),
    };
    return q;
  };
  return { from, files, storage: { from: () => ({ upload: async (p, b) => (files.set(p, b), { error: null }), remove: async () => ({}) }) } };
}

let mails, broken;
globalThis.fetch = async (url) => {
  const u = new URL(url), ok = (j) => ({ ok: true, status: 200, json: async () => j });
  if (u.hostname === "oauth2.googleapis.com") return ok({ access_token: "t" });
  const p = u.pathname.replace("/gmail/v1/users/me", "");
  if (p === "/messages") {
    const who = /from:(\S+)/.exec(u.searchParams.get("q"))[1];
    // Newest first and at most 100 to a page, like Gmail.
    const all = mails.filter((m) => String(m.from).includes(who)).sort((a, b) => (b.at ?? 0) - (a.at ?? 0)), from = Number(u.searchParams.get("pageToken") ?? 0);
    return ok({ messages: all.slice(from, from + 100).map((m) => ({ id: m.id })), ...(all.length > from + 100 ? { nextPageToken: String(from + 100) } : {}) });
  }
  const [, , id, , att] = p.split("/"), m = mails.find((x) => x.id === id);
  if (id === broken) return { ok: false, status: 503, json: async () => ({}) };
  if (!m) return { ok: false, status: 404, json: async () => ({}) };
  if (u.searchParams.get("format") === "minimal") return ok({ internalDate: String(m.at ?? 1798300000000) });
  if (att) return ok({ data: m.files[Number(att)][1].toString("base64url") });
  const H = (name, value) => (value == null ? [] : [value].flat().map((v) => ({ name, value: v })));
  return ok({ internalDate: String(m.at ?? 1798300000000), payload: {
    headers: [...H("Authentication-Results", m.auth ?? PASS), ...H("From", m.from), ...H("To", m.to ?? VAULT), ...H("Cc", m.cc), ...H("Subject", m.subject)],
    parts: [{ mimeType: "text/plain", body: { data: Buffer.from(m.body ?? "").toString("base64url") } },
      { mimeType: "text/html", body: { data: Buffer.from(m.html ?? "").toString("base64url") } },
      ...m.files.map(([filename, b], i) => ({ filename, mimeType: "application/octet-stream", body: { attachmentId: String(i), size: b.length } }))],
  } });
};

const LOOP = (k, status) => ({ item_key: `loop:${k}`, message_id: `loop:${k}`, attachment_name: "Dotloop deal", status });
let n = 0;
async function run(mail, { docs = [], own = ME, again = false, items = [], started = true, broken: b = null } = {}) {
  broken = b;
  const list = [mail].flat().map((m) => ({ id: `m${++n}`, from: `Owner Name <${ME}>`, subject: "", files: [["Paper.pdf", PDF]], ...m }));
  mails = list;
  const t = { deals: DEALS.map((d) => ({ ...d })), deal_documents: docs.map((d) => ({ status: "ready", visible_to_client: true, ...d })), vault_mail_items: [...(started ? [LOOP("start", "skipped")] : []), ...items],
    vault_mail_settings: [{ id: 1, gmail_address: VAULT, allowed_sender: DOTLOOP, own_sender: own, refresh_token: "r" }] };
  const db = fakeDb(t);
  const out = await runVaultCheck(db);
  if (again) { const second = await runVaultCheck(db); assert.equal(second.filed, 0, "nothing files twice"); }
  const filed = t.deal_documents.filter((d) => d.storage_path);
  return { out, t, filed, where: filed.map((d) => d.deal_id).sort().join(","), notes: t.vault_mail_items.filter((i) => !i.item_key.startsWith("loop:")).map((i) => `${i.status}: ${i.note}`), db };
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
  "a pass behind an escaped quote": { auth: String.raw`mx.google.com; spf=pass smtp.mailfrom="a\"; dkim=pass header.i=@gmail.com; dmarc=pass header.from=gmail.com; x=\"b"@evil.com; dmarc=fail header.from=gmail.com` },
  "no result at all": { auth: [] },
  "an old email of Zack's to someone else, passed along": { to: "someone@else.com" },
};
for (const [name, m] of Object.entries(forged)) await check(`refused: ${name}`, async () => { const r = await run({ subject: "215 Paca Ln", ...m }); waits(r); assert.match(r.notes[0], /^failed: Couldn't confirm/); });
await check("vault in Cc is fine", async () => assert.equal((await run({ subject: "215 Paca Ln", to: "x@y.com", cc: `Vault <${VAULT}>` })).where, "paca"));

for (const [name, m] of Object.entries({
  "no address": { subject: "Signed contract" }, "an address with no deal": { subject: "77 Nowhere Rd" }, "a different street, same number": { subject: "215 Pacatome Ln" },
  "a longer house number": { subject: "1215 Paca Ln" }, "half the street name": { subject: "106 Birch Hollow" }, "a longer street name": { subject: "215 Paca Creek Rd" },
  "a different kind of street": { subject: "106 Birch Falls Ct" }, "a different direction": { subject: "314 E Valley Way" }, "a different town": { subject: "215 Paca Ln, Madison, AL 35758" },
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

// ---- Dotloop: the headers and links are laid out like a real share ----
const DL_AUTH = `mx.google.com; dkim=pass header.i=@email.dotloop.com header.s=smtpapi header.b="Uu/Q6mGf"; dkim=pass header.i=@sendgrid.info header.s=smtpapi header.b=ZFrpyBXz; spf=pass (google.com: domain of bounces+1-2-vault=gmail.com@email.dotloop.com designates 1.2.3.4 as permitted sender) smtp.mailfrom="bounces+1-2-vault=gmail.com@email.dotloop.com"; dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=dotloop.com`;
const FAIL = "mx.google.com; dkim=fail header.i=@evil.com; spf=pass smtp.mailfrom=x@evil.com; dmarc=fail header.from=dotloop.com";
const links = (id) => `<a href="https://www.dotloop.com/m/invitation/loop?code=ab-1&viewId=336615454&af32c1=x&id=${id}&__ct_lid=9">x</a><a href="https://www.dotloop.com/m/invitation/document?code=ab-1&amp;viewId=336615454&amp;documentId=11%2C12&amp;id=${id}&amp;__ct_lid=8">VIEW</a>`;
const share = (over = {}) => ({ from: `"Zack Yother (via dotloop)" <${DOTLOOP}>`, auth: DL_AUTH, to: `Command Center <${VAULT}>`, subject: "Please review 1 document for 215 Paca Ln, Huntsville AL 35811", html: links(247559578), files: [["Survey.pdf", PDF]], ...over });
const OKAYED = { items: [LOOP(247559578, "filed")] };

await check("Dotloop, okayed deal: files and shows, newest copy only", async () => {
  const r = await run(share({ subject: "Please review 1 document for 109 Cotton Seed Court, New Market, AL", files: [["Financed Sales Contract.pdf", PDF]] }),
    { ...OKAYED, again: true, docs: [{ id: "old", deal_id: "cotton-s", label: "Financed Sales Contract" }] });
  assert.equal(r.where, "cotton-b,cotton-s");
  assert.equal(r.filed.every((d) => d.visible_to_client), true);
  assert.equal(r.t.deal_documents.find((d) => d.id === "old").visible_to_client, false);
});
await check("Dotloop, new deal: waits, asks once, files after his OK, then files by itself", async () => {
  const r = await run([share({ files: [["Survey.pdf", PDF], ["Wire Instructions.pdf", PDF]] })]);
  waits(r);
  assert.deepEqual(r.notes, Array(2).fill("no_deal: Waiting for your OK on this Dotloop deal"));
  const asks = () => r.t.vault_mail_items.filter((i) => i.item_key === "loop:247559578");
  await runVaultCheck(r.db);
  assert.equal(asks().length, 1); assert.equal(asks()[0].status, "no_deal"); assert.equal(r.t.vault_mail_items.length, 4);
  asks(); r.t.vault_mail_items.find((i) => i.item_key === "loop:247559578").status = "filed";
  assert.equal((await runVaultCheck(r.db)).filed, 2);
  assert.equal(r.t.vault_mail_items.some((i) => i.item_key.includes("|loop:")), false, "nothing is left waiting");
  mails.push({ id: "later", ...share({ files: [["Appraisal.pdf", PDF]] }) });
  assert.equal((await runVaultCheck(r.db)).filed, 1, "the next share from that deal needs no OK");
  mails.push({ id: "stranger", ...share({ html: links(999) }) });
  assert.equal((await runVaultCheck(r.db)).filed, 0, "a different Dotloop deal for the same home still waits");
});
await check("Dotloop, turned down: never files", async () => {
  const r = await run(share(), { items: [LOOP(247559578, "skipped")] });
  waits(r); assert.match(r.notes[0], /^skipped: You said/);
});
for (const [name, m, why] of [
  ["a result the sender wrote under Google's", { auth: [FAIL, DL_AUTH] }, /came from Dotloop/],
  ["a result from another server", { auth: DL_AUTH.replace("mx.google.com", "mx.evil.com") }, /came from Dotloop/],
  ["a pass hidden in quoted text", { auth: `mx.google.com; spf=pass smtp.mailfrom="; dkim=pass header.i=@dotloop.com; dmarc=pass header.from=dotloop.com;"@evil.com; dmarc=fail header.from=dotloop.com` }, /came from Dotloop/],
  ["a pass behind an escaped quote", { auth: String.raw`mx.google.com; spf=pass smtp.mailfrom="a\"; dkim=pass header.i=@dotloop.com; dmarc=pass header.from=dotloop.com; x=\"b"@evil.com; dmarc=fail header.from=dotloop.com` }, /came from Dotloop/],
  ["two DMARC results", { auth: `${DL_AUTH}; dmarc=fail header.from=dotloop.com` }, /came from Dotloop/],
  ["a second To line", { to: ["someone@else.com", VAULT] }, /wasn't sent to the vault/],
  ["a second Subject line", { subject: ["Please review 1 document for 106 Birch Falls Drive", "Please review 1 document for 215 Paca Ln"] }, /wasn't sent to the vault/],
  ["signed by a look-alike", { auth: DL_AUTH.replaceAll("@email.dotloop.com", "@evildotloop.com") }, /came from Dotloop/],
  ["From line not confirmed", { auth: DL_AUTH.replace("dmarc=pass", "dmarc=fail") }, /came from Dotloop/],
  ["no result", { auth: [] }, /came from Dotloop/],
  ["two From lines", { from: [`"Zack Yother (via dotloop)" <${DOTLOOP}>`, "<evil@gmail.com>"] }, /came from Dotloop/],
  ["another address with Dotloop's in the name", { from: `"Zack Yother (via dotloop) <${DOTLOOP}>" <${DOTLOOP}.evil.com>` }, /came from Dotloop/],
  ["someone else's share", { from: `"Pat Smith (via dotloop)" <${DOTLOOP}>` }, /Your name isn't/],
  ["a name with his inside it", { from: `"Not Zack Yother (via dotloop)" <${DOTLOOP}>` }, /Your name isn't/],
  ["a share to someone else, passed along", { to: "someone@else.com" }, /wasn't sent to the vault/],
]) await check(`Dotloop refused even on an okayed deal: ${name}`, async () => { const r = await run(share(m), OKAYED); waits(r); assert.match(r.notes[0], /^failed:/); assert.match(r.notes[0], why); });
await check("Dotloop links that name two deals, or none, need an OK of their own", async () => {
  for (const html of [links(247559578) + links(999), "", "https://www.dotloop.com/m/invitation/loop?id=247559578", '<a href="https://evil.example/dotloop.com/invitation/x?id=247559578">x</a>', links(247559578) + " https://www.dotloop.com/m/invitation/loop?id=999", '<a href="https://www.dotloop.com/m/invitation/loop?code=1&viewId=247559578">x</a>']) {
    const r = await run(share({ html }), OKAYED);
    waits(r); assert.equal(r.t.vault_mail_items.some((i) => /^loop:mail-/.test(i.item_key) && i.status === "no_deal"), true);
  }
});
await check("Dotloop: an answer is never written over, and a stopped run loses nothing", async () => {
  const r = await run(share({ files: [["One.pdf", PDF], ["Two.pdf", PDF]] }));
  r.t.vault_mail_items.find((i) => i.item_key === "loop:247559578").status = "filed";
  const from = r.db.from; let docs = 0;
  r.db.from = (t) => { if (t === "deal_documents" && ++docs > 2) throw new Error("stopped"); return from(t); };
  await runVaultCheck(r.db); r.db.from = from;
  assert.equal(r.t.vault_mail_items.some((i) => i.attachment_name === "Two.pdf" && i.status !== "filed"), true, "paper two is still on the list");
  await runVaultCheck(r.db);
  assert.deepEqual(r.t.deal_documents.map((d) => d.label).sort(), ["One", "Two"]);
});
await check("Dotloop answers can't be read: his own emails still file, Dotloop waits", async () => {
  const r = await run([share({ id: "dl" }), { subject: "215 Paca Ln", files: [["Mine.pdf", PDF]] }], { started: false, items: [{ item_key: "bad|x|paca", message_id: "bad", attachment_name: "x", status: "filed", received_at: "2026-12-20T00:00:00Z" }], broken: "bad" });
  assert.deepEqual(r.filed.map((d) => d.label), ["Mine"]); assert.match(r.out.note, /Dotloop papers wait/);
});
await check("the first check remembers deals already filing, and only those", async () => {
  const at = Date.parse("2026-12-22T22:00:00Z"), late = Date.parse("2026-12-25T09:00:00Z");
  const row = (id, when) => ({ item_key: `${id}|Old.pdf|paca`, message_id: id, attachment_name: "Old.pdf", loop_address: "215 Paca Ln", deal_id: "paca", status: "filed", received_at: new Date(when).toISOString() });
  const r = await run([share({ id: "old1", at }), share({ id: "late", at: late, html: links(777) }), share({ id: "fresh", at: late, files: [["New.pdf", PDF]] })],
    { started: false, docs: [{ id: "kept", deal_id: "paca", label: "Old" }], items: [row("old1", at), row("late", late), row("deleted", at)] });
  assert.deepEqual(r.filed.map((d) => d.label), ["New"]);
  const by = Object.fromEntries(r.t.vault_mail_items.map((i) => [i.item_key, i.status]));
  assert.equal(by["loop:247559578"], "filed"); assert.equal(by["loop:777"], undefined); assert.equal(by["loop:start"], "skipped");
  assert.equal(r.t.deal_documents.find((d) => d.id === "kept").visible_to_client, true, "papers already showing stay");
});

// ---- Which home an address means ----
// Loop names as Dotloop writes them, and the deal each has to find.
const PAIRS = [
  ["109 Cotton Seed Court, New Market, AL, USA", "109 Cotton Seed Court, New Market, AL 35761"],
  ["2204 Shannonhouse Road Southwest, Huntsville, AL, USA", "2204 Shannonhouse Rd SW, Huntsville, AL"],
  ["316 Wingate Avenue Southwest, Huntsville, AL, USA", "316 Wingate Avenue SW, Huntsville, AL"],
  ["132 Perdido Bay Drive, Huntsville, AL, USA", "132 Perdido Bay Drive, Huntsville, AL 35811"],
  ["2811 Stepper St SE, Owens Cross Roads AL 35763", "2811 Stepper St SE, Owens Cross Roads, AL 35763"],
  ["7009 Lost Creek Dr, Huntsville,35806 - LISTING - Jordan & Someone", "7009 Lost Creek Dr, Huntsville, AL 35806"],
  ["106 Birch Falls Drive, Hazel Green, AL, USA", "106 Birch Falls Drive, Hazel Green, AL"],
  ["1413 Blandenburg St SW, Cullman, AL, USA", "1413 Blandenburg St SW, Cullman, AL 35055"],
  ["5013 Montauk Trail SE, Owens Cross Roads, AL, USA", "5013 Montauk Trail SE, Owens Cross Roads, AL, USA"],
];
const BOOK = PAIRS.map(([, a], i) => deal(`p${i}`, "sell", a));
await check("every real Dotloop name finds its own deal, and only that one", () => PAIRS.forEach(([loop], i) => assert.deepEqual(R.matchLoop(loop, BOOK).deals.map((d) => d.id), [`p${i}`], loop)));
const finds = (loop, ...addresses) => R.matchLoop(loop, addresses.map((a, i) => deal(String(i), "sell", a))).deals.length;
await check("the same home written another way still matches", () => {
  for (const [a, b] of [["314 West Valley Way, Huntsville AL 35811", "314 W Valley Way, Huntsville, AL"], ["215 PACA LN Huntsville AL 35811", "215 Paca Lane, Huntsville, AL"], ["12 Fox Run Dr, Madison, AL", "12 Fox Run, Madison"], ["100 Main St S.W., Huntsville, AL", "100 Main Street SW"],
    ["8 County Road 222, Cullman, AL", "8 County Rd 222, Cullman, AL 35057"], ["40 Oak Dr, Hampton Cove, AL 35763", "40 Oak Dr, Owens Cross Roads, AL 35763"]]) assert.equal(finds(a, b), 1, `${a} = ${b}`);
});
await check("a different home never matches", () => {
  for (const [a, b] of [["106 Birch Hollow Drive, Hazel Green, AL", "106 Birch Falls Drive, Hazel Green, AL"], ["100 Main St NW, Huntsville, AL", "100 Main St SW, Huntsville, AL"], ["100 Main St, Madison, AL", "100 Main St, Huntsville, AL"], ["109 Cotton Seed Ln, New Market, AL", "109 Cotton Seed Ct, New Market, AL"],
    ["1109 Cotton Seed Ct, New Market, AL", "109 Cotton Seed Ct, New Market, AL"], ["5 Oak St Unit 4, Huntsville, AL", "5 Oak St Unit 7, Huntsville, AL"], ["8 County Road 223, Cullman, AL", "8 County Rd 222, Cullman, AL"]]) assert.equal(finds(a, b), 0, `${a} is not ${b}`);
});
await check("an address that could be two homes waits and says so", () => {
  const two = ["100 Main St NW, Huntsville, AL", "100 Main St SW, Huntsville, AL"];
  assert.equal(finds("100 Main St, Huntsville, AL", ...two), 0); assert.equal(finds("100 Main St SW, Huntsville, AL", ...two), 1);
  assert.match(R.matchLoop("100 Main St, Huntsville, AL", two.map((a, i) => deal(String(i), "sell", a))).why, /More than one/);
  assert.match(R.matchLoop("106 Birch Hollow, Hazel Green, AL", BOOK).why, /Not quite the same address as your deal at 106 Birch Falls/);
});

// ---- Several papers, several copies ----
const at = (d) => Date.parse(`2026-12-${d}T15:00:00Z`);
const shown = (r, dealId = "paca") => r.t.deal_documents.filter((d) => d.deal_id === dealId && d.visible_to_client).map((d) => d.label).sort();
const latest = (r, id) => { const i = r.t.vault_mail_items.find((x) => x.message_id === id && x.status === "filed"); return r.t.deal_documents.find((d) => d.id === i.document_id); };
await check("three copies before one check: the latest one shared is the one showing", async () => {
  const r = await run([share({ id: "mid", at: at(23) }), share({ id: "new", at: at(24) }), share({ id: "old", at: at(22) })], OKAYED);
  assert.equal(r.filed.length, 3); assert.deepEqual(shown(r), ["Survey"]);
  assert.equal(latest(r, "new").visible_to_client, true);
});
await check("an older copy that waited never takes the newer one's place", async () => {
  const r = await run([share({ id: "older", at: at(20), html: links(555) }), share({ id: "newer", at: at(24) })], { items: [LOOP(247559578, "filed"), LOOP(555, "no_deal")] });
  assert.equal(latest(r, "newer").visible_to_client, true);
  r.t.vault_mail_items.find((i) => i.item_key === "loop:555").status = "filed"; // he okays the older one's deal later
  assert.equal((await runVaultCheck(r.db)).filed, 1);
  assert.deepEqual(shown(r), ["Survey"]); assert.equal(latest(r, "newer").visible_to_client, true);
  assert.deepEqual([latest(r, "older").visible_to_client, latest(r, "older").label], [false, "Survey (earlier version)"]);
});
await check("papers in one email are all kept and told apart", async () => {
  const names = (...x) => x.map((f) => [f, PDF]);
  for (const [files, want] of [
    [names("Addendum (1).pdf", "Addendum (2).pdf"), ["Addendum 1", "Addendum 2"]], [names("A.pdf", "A.pdf", "A 2.pdf"), ["A", "A 2", "A 3"]],
    [names("Seller ECS.xlsx - #1 (74).pdf", "Seller ECS.xlsx - #2 (75).pdf"), ["Seller ECS 1", "Seller ECS 2"]], [names("Disclosure.pdf", "Disclosure (1).pdf"), ["Disclosure", "Disclosure 1"]],
  ]) {
    const r = await run([share({ id: "first", at: at(20), files }), share({ id: "again", at: at(21), files })], { ...OKAYED, again: true });
    assert.equal(r.filed.length, files.length * 2); assert.deepEqual(shown(r), want);
    assert.equal(r.t.deal_documents.filter((d) => d.visible_to_client).every((d) => r.t.vault_mail_items.some((i) => i.document_id === d.id && i.message_id === "again")), true, "a second share replaces each one with its own newer copy");
  }
});
await check("more than 100 emails: the oldest still files", async () => {
  const r = await run(Array.from({ length: 230 }, (_, i) => share({ id: `x${i}`, at: at(10) + i * 60000, files: [[`Paper ${i}.pdf`, PDF]] })), OKAYED);
  assert.equal(r.filed.length, 230);
});

// ---- The buyer and the seller at one address ----
await check("both sides: each paper's name decides, or it waits", () => {
  for (const [f, side] of Object.entries({
    "Listing Agreement Amendment - Price Reduction.pdf": "sell", "Exclusive Right to Sell.pdf": "sell", "Seller Net Sheet.pdf": "sell", "Seller's Disclosure.pdf": "sell", "Seller ECS.pdf": "sell",
    "Buyer Agency Agreement.pdf": "buy", "Buyer's Agency Agreement Amendment.pdf": "buy", "Pre-Approval Letter.pdf": "buy", "Proof of Funds.pdf": "buy", "Buyer ECS.pdf": "buy",
    "Financed Sales Contract.pdf": "both", "Addendum 3.pdf": "both", "Seller's Counter Offer.pdf": "both", "Buyer Counter Offer.pdf": "both", "Dual Agency Consent - Buyer and Seller.pdf": "both",
    "Scan0042.pdf": null, "Buyer Agreement Addendum.pdf": null, "Net Sheet for buyer.pdf": null, "Office Policy.pdf": null,
  })) assert.equal(R.sideFor(f), side, f);
});
await check("both sides: a waiting paper files where he says on Today, and only there", async () => {
  const mail = share({ subject: "Please review 1 document for 109 Cotton Seed Court, New Market, AL", files: [["Scan0042.pdf", PDF]] });
  for (const [side, where] of [["buy", "cotton-b"], ["sell", "cotton-s"], ["both", "cotton-b,cotton-s"]]) {
    const r = await run(mail, OKAYED);
    waits(r); assert.equal(r.notes[0], `no_deal: ${R.SIDE_NOTE}`);
    r.t.vault_mail_items.find((i) => i.note === R.SIDE_NOTE).side = side;
    await runVaultCheck(r.db);
    assert.equal(r.t.deal_documents.map((d) => d.deal_id).sort().join(","), where);
    assert.equal(r.t.vault_mail_items.some((i) => i.status === "no_deal"), false);
  }
  const no = await run(mail, { items: [LOOP(247559578, "skipped"), { item_key: "x", message_id: "x", attachment_name: "x", status: "no_deal", side: "buy" }] });
  assert.equal(no.filed.length, 0, "picking a side never gets a paper past his no");
});
await check("a paper he cleared from Today stays cleared", async () => {
  const r = await run(share({ subject: "Please review 2 documents for 109 Cotton Seed Court, New Market, AL", files: [["Scan1.pdf", PDF], ["Scan2.pdf", PDF]] }), OKAYED);
  Object.assign(r.t.vault_mail_items.find((i) => i.attachment_name === "Scan1.pdf"), { status: "skipped", note: "Cleared from Today" });
  await runVaultCheck(r.db);
  assert.deepEqual(r.t.vault_mail_items.filter((i) => /Scan/.test(i.attachment_name)).map((i) => i.status), ["skipped", "no_deal"]);
});
console.log("All vault filing checks passed.");
