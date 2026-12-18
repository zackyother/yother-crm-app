"use server";
import { revalidatePath } from "next/cache";
import { requireAgent } from "@/lib/supabase-server";

async function agentOnly() {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  return sb;
}
const t = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (v: string) => { const n = Number(v.replace(/[$,\s]/g, "")); return v && isFinite(n) ? n : null; };
const done = () => { revalidatePath("/console/market"); revalidatePath("/deal"); };

export async function saveNote(f: FormData) {
  const sb = await agentOnly();
  const row = { title: t(f, "title"), body: t(f, "body"), area: t(f, "area") || null, published: f.get("published") === "on" };
  if (!row.title || !row.body) return;
  const id = t(f, "id");
  if (id) await sb.from("market_notes").update(row).eq("id", id);
  else await sb.from("market_notes").insert(row);
  done();
}

export async function deleteNote(f: FormData) {
  const sb = await agentOnly();
  await sb.from("market_notes").delete().eq("id", t(f, "id"));
  done();
}

export async function addSale(f: FormData) {
  const sb = await agentOnly();
  const sold_price = num(t(f, "sold_price"));
  const sold_on = t(f, "sold_on");
  const area = t(f, "area");
  if (!sold_price || !sold_on || !area) return;
  await sb.from("area_sales").insert({
    area, street: t(f, "street") || null, beds: num(t(f, "beds")), baths: num(t(f, "baths")),
    sqft: num(t(f, "sqft")), sold_price, sold_on,
  });
  done();
}

// Paste rows from a spreadsheet or MLS export: Street, Beds, Baths, Sq ft, Sold price, Sold date.
// Tabs or commas both work; a header row is skipped.
export async function pasteSales(f: FormData) {
  const sb = await agentOnly();
  const area = t(f, "area");
  if (!area) return;
  const rows = t(f, "rows").split(/\r?\n/).map((line) => line.split(line.includes("\t") ? "\t" : ","));
  const out = rows.flatMap((c) => {
    const [street, beds, baths, sqft, price, date] = c.map((x) => x.trim());
    const sold_price = num(price ?? "");
    const d = date ? new Date(date) : null;
    if (!sold_price || !d || isNaN(d.getTime())) return [];
    return [{ area, street: street || null, beds: num(beds ?? ""), baths: num(baths ?? ""), sqft: num(sqft ?? ""), sold_price, sold_on: d.toISOString().slice(0, 10) }];
  });
  if (out.length) await sb.from("area_sales").insert(out.slice(0, 500));
  done();
}

export async function deleteSale(f: FormData) {
  const sb = await agentOnly();
  await sb.from("area_sales").delete().eq("id", t(f, "id"));
  done();
}
