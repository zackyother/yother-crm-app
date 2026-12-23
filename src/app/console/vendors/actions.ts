"use server";
import { revalidatePath } from "next/cache";
import { requireAgent } from "@/lib/supabase-server";
import { VENDOR_CATEGORIES } from "@/lib/vendors";

const done = () => { revalidatePath("/console/vendors"); revalidatePath("/console/contacts"); revalidatePath("/console/deals"); revalidatePath("/deal"); };
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

// Recommend a contact to clients (or update how they're shown). Saving again just edits.
export async function saveVendor(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const category = str(form, "category");
  if (!(VENDOR_CATEGORIES as readonly string[]).includes(category)) throw new Error("Pick a kind of vendor");
  const row = {
    contact_id: str(form, "contact_id"),
    category,
    blurb: str(form, "blurb").slice(0, 160) || null,
    active: form.get("active") !== "off",
    updated_at: new Date().toISOString(),
  };
  const { error } = await sb.from("recommended_vendors").upsert(row, { onConflict: "contact_id" });
  if (error) throw new Error(error.message);
  done();
}

// Stop recommending someone. Their tap history goes with them.
export async function removeVendor(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  await sb.from("recommended_vendors").delete().eq("contact_id", str(form, "contact_id"));
  done();
}

export async function setVendorActive(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  await sb.from("recommended_vendors").update({ active: str(form, "active") === "on", updated_at: new Date().toISOString() }).eq("id", str(form, "id"));
  done();
}

// Put a vendor at the top of one deal's card as "On your deal" (the lender on this purchase).
export async function addDealVendor(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const vendor = str(form, "vendor_id");
  if (!vendor) return;
  await sb.from("deal_vendors").upsert({ deal_id: str(form, "deal_id"), vendor_id: vendor }, { onConflict: "deal_id,vendor_id", ignoreDuplicates: true });
  done();
}

export async function removeDealVendor(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  await sb.from("deal_vendors").delete().eq("deal_id", str(form, "deal_id")).eq("vendor_id", str(form, "vendor_id"));
  done();
}

// Keep one recommended vendor off one deal's page (a client who is a lender shouldn't see another
// lender). Hiding also takes the vendor off "On your deal" there.
export async function hideDealVendor(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const vendor = str(form, "vendor_id");
  const deal = str(form, "deal_id");
  if (!vendor || !deal) return;
  await sb.from("deal_vendor_hides").upsert({ deal_id: deal, vendor_id: vendor }, { onConflict: "deal_id,vendor_id", ignoreDuplicates: true });
  await sb.from("deal_vendors").delete().eq("deal_id", deal).eq("vendor_id", vendor);
  done();
}

export async function unhideDealVendor(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  await sb.from("deal_vendor_hides").delete().eq("deal_id", str(form, "deal_id")).eq("vendor_id", str(form, "vendor_id"));
  done();
}
