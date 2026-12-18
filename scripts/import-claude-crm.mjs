// Copies the Claude CRM export (contacts.json, properties.json, meta.json) into Supabase.
// Usage: node scripts/import-claude-crm.mjs <folder with the export files>
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.
// Safe to run twice: rows are matched on legacy_id.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const dir = process.argv[2];
if (!dir) { console.error("Give the export folder"); process.exit(1); }
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const load = async (f) => JSON.parse(await readFile(join(dir, f), "utf8"));
const day = (v) => (v ? String(v).slice(0, 10) : null);
const num = (v) => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));
const must = ({ error, data }) => { if (error) throw error; return data; };

const contacts = await load("contacts.json");
const idMap = {};
for (const c of contacts) {
  const row = must(await db.from("contacts").upsert({
    legacy_id: c.id, name: c.name || "(no name)", company: c.company, type: c.type || "Sphere", stage: c.stage || "Sphere",
    tier: ["A","B","C","P","L"].includes(c.tier) ? c.tier : null,
    email: c.email, email2: c.email2, phone: c.phone, household: c.household,
    tags: Array.isArray(c.tags) ? c.tags : (c.tags ? String(c.tags).split(",").map((s) => s.trim()).filter(Boolean) : []),
    source: c.source, cadence: Number.isFinite(+c.cadence) ? +c.cadence : 0, last_touch: day(c.lastTouch), next_touch: day(c.nextTouch),
    birthday: day(c.birthday), home_anniv: day(c.homeAnniv), address: c.address,
    criteria: c.criteria ?? {}, attrs: c.attrs ?? [], ford: c.ford ?? {}, e8: c.e8 ?? {}, created_on: day(c.created),
    notes: c.notes, draft: c.draft ?? null, report_draft: c.reportDraft ?? null,
    not_dup: Array.isArray(c.notDup) ? c.notDup.length > 0 : !!c.notDup, not_dup_ids: Array.isArray(c.notDup) ? c.notDup : [],
  }, { onConflict: "legacy_id" }).select("id").single());
  idMap[c.id] = row.id;
  await db.from("touches").delete().eq("contact_id", row.id);
  const log = (c.log ?? []).map((l) => ({ contact_id: row.id, happened_on: day(l.d) ?? day(c.created) ?? "2026-01-01", kind: l.t || "note", note: l.n }));
  if (log.length) must(await db.from("touches").insert(log));
  await db.from("buyer_homes").delete().eq("contact_id", row.id);
  const homes = (c.homes ?? []).map((h) => ({ contact_id: row.id, address: h.address, price: num(h.price), status: h.status, sent_on: day(h.d), link: h.link, note: h.n }));
  if (homes.length) must(await db.from("buyer_homes").insert(homes));
}
console.log(`contacts: ${contacts.length}`);

const props = await load("properties.json");
for (const p of props) {
  const row = must(await db.from("properties").upsert({
    legacy_id: p.id, address: p.address || "(no address)", city: p.city, zip: p.zip, status: p.status,
    list_price: num(p.listPrice), list_date: day(p.listDate), mls: p.mls, link: p.link,
    beds: num(p.beds), baths: num(p.baths), sqft: num(p.sqft), notes: p.notes, report_draft: p.reportDraft,
  }, { onConflict: "legacy_id" }).select("id").single());
  await db.from("property_sellers").delete().eq("property_id", row.id);
  const sellers = (p.sellerIds ?? []).filter((s) => idMap[s]).map((s) => ({ property_id: row.id, contact_id: idMap[s] }));
  if (sellers.length) must(await db.from("property_sellers").insert(sellers));
  await db.from("property_activity").delete().eq("property_id", row.id);
  const act = (p.activity ?? []).map((a) => ({ property_id: row.id, happened_on: day(a.d) ?? "2026-01-01", kind: a.t || "note", value: num(a.v), note: a.n }));
  if (act.length) must(await db.from("property_activity").insert(act));
}
console.log(`properties: ${props.length}`);

const meta = await load("meta.json");
for (const m of meta) must(await db.from("meta").upsert({ key: m.id, value: m }, { onConflict: "key" }));
console.log(`meta: ${meta.length}`);
