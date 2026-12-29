"use server";
import { revalidatePath } from "next/cache";
import { requireAgent } from "@/lib/supabase-server";
import { fromCentral } from "@/lib/time";

const STARTER_STEPS: Record<string, string[]> = {
  sell: ["Sign the listing agreement", "Photos and listing go live", "Review offers", "Inspection", "Appraisal", "Final walk-through", "Closing"],
  buy: ["Get pre-approved", "Tour homes", "Offer accepted", "Inspection", "Appraisal", "Final walk-through", "Closing"],
};

async function agentOnly() {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  return sb;
}
const text = (form: FormData, k: string) => String(form.get(k) ?? "").trim();
const money = (form: FormData, k: string) => {
  const v = text(form, k).replace(/[$,\s]/g, "");
  return v && !Number.isNaN(Number(v)) ? Number(v) : null;
};
const done = () => { revalidatePath("/console/deals"); revalidatePath("/console"); revalidatePath("/deal"); revalidatePath("/homes"); };

// Create a deal or update where it stands. Only you can run these.
export async function saveDeal(form: FormData) {
  const sb = await agentOnly();
  const id = text(form, "id");
  const update = text(form, "latest_update");
  const row: Record<string, unknown> = {
    kind: text(form, "kind") || "sell",
    address: text(form, "address"),
    price: money(form, "price"),
    stage: Math.min(6, Math.max(1, Number(form.get("stage") ?? 1) || 1)),
    next_deadline_label: text(form, "next_deadline_label") || null,
    next_deadline_at: fromCentral(text(form, "next_deadline_at")),
    latest_update: update || null,
    closing_on: text(form, "closing_on") || null,
    market_area: text(form, "market_area") || null,
    status: text(form, "status") || "active",
    mls_number: text(form, "mls_number") || null,
    photo_url: /^https:\/\//.test(text(form, "photo_url")) ? text(form, "photo_url") : null,
  };
  row.listing_key = await listingKeyFor(sb, row.mls_number as string | null);
  // Only stamp the update time when the wording changed, so the client page shows when you last wrote.
  if (id) {
    const { data: before } = await sb.from("deals").select("latest_update").eq("id", id).single();
    if ((before?.latest_update ?? "") !== update) row.latest_update_at = update ? new Date().toISOString() : null;
    await sb.from("deals").update(row).eq("id", id);
  } else {
    row.latest_update_at = update ? new Date().toISOString() : null;
    const { data } = await sb.from("deals").insert(row).select("id").single();
    if (data && form.get("starter_steps")) {
      await sb.from("deal_steps").insert(STARTER_STEPS[String(row.kind)].map((label, i) => ({ deal_id: data.id, label, sort: i })));
    }
    const client = text(form, "contact_id");
    if (data && client) await sb.from("deal_clients").upsert({ deal_id: data.id, contact_id: client });
  }
  done();
}

// Takes one earlier update off the client's page. The newest one is changed or cleared in the deal's own box.
export async function removeUpdate(form: FormData) {
  const sb = await agentOnly();
  const { error } = await sb.from("deal_updates").delete().eq("id", text(form, "id"));
  if (error) throw new Error(`Could not remove the update: ${error.message}`);
  done();
}

// The listing this MLS number points to, if the feed has brought it in yet. If not, the database
// links it on its own the moment the listing arrives.
async function listingKeyFor(sb: Awaited<ReturnType<typeof agentOnly>>, mls: string | null) {
  if (!mls) return null;
  const { data } = await sb.from("listings").select("listing_key").eq("listing_id", mls).maybeSingle();
  return data?.listing_key ?? null;
}

// Homes a buyer plans to see. Shown on their page with photos once the feed has them.
export async function addTourHome(form: FormData) {
  const sb = await agentOnly();
  const dealId = text(form, "deal_id");
  const mls = text(form, "mls_number") || null;
  const address = text(form, "address") || null;
  if (!mls && !address) return;
  const { data: last } = await sb.from("deal_homes").select("sort").eq("deal_id", dealId).order("sort", { ascending: false }).limit(1);
  await sb.from("deal_homes").insert({
    deal_id: dealId, mls_number: mls, address, listing_key: await listingKeyFor(sb, mls),
    tour_at: fromCentral(text(form, "tour_at")), note: text(form, "note") || null, sort: (last?.[0]?.sort ?? -1) + 1,
  });
  done();
}

export async function removeTourHome(form: FormData) {
  const sb = await agentOnly();
  await sb.from("deal_homes").delete().eq("id", text(form, "id"));
  done();
}

export async function addClient(form: FormData) {
  const sb = await agentOnly();
  const client = text(form, "contact_id");
  if (client) await sb.from("deal_clients").upsert({ deal_id: text(form, "deal_id"), contact_id: client });
  done();
}

export async function removeClient(form: FormData) {
  const sb = await agentOnly();
  await sb.from("deal_clients").delete().eq("deal_id", text(form, "deal_id")).eq("contact_id", text(form, "contact_id"));
  done();
}

// Checklist steps the client sees on their deal page.
export async function addStep(form: FormData) {
  const sb = await agentOnly();
  const dealId = text(form, "deal_id");
  const label = text(form, "label");
  if (!label) return;
  const { data: last } = await sb.from("deal_steps").select("sort").eq("deal_id", dealId).order("sort", { ascending: false }).limit(1);
  await sb.from("deal_steps").insert({ deal_id: dealId, label, due_at: fromCentral(text(form, "due_at")), sort: (last?.[0]?.sort ?? -1) + 1 });
  done();
}

export async function toggleStep(form: FormData) {
  const sb = await agentOnly();
  await sb.from("deal_steps").update({ done: text(form, "done") !== "true" }).eq("id", text(form, "id"));
  done();
}

export async function deleteStep(form: FormData) {
  const sb = await agentOnly();
  await sb.from("deal_steps").delete().eq("id", text(form, "id"));
  done();
}

// Offers on a sale, and a buyer's own offers (there the label is the home's address). Net to seller is the price less concessions and estimated costs. With no estimate
// of the costs there's no net either: a net without them would look too good.
export async function addOffer(form: FormData) {
  const sb = await agentOnly();
  const price = money(form, "price");
  if (price == null) return;
  const concessions = money(form, "concessions") ?? 0;
  const est = money(form, "est_costs");
  await sb.from("offers").insert({
    deal_id: text(form, "deal_id"), label: text(form, "label") || null, financing: text(form, "financing") || null,
    price, concessions, est_costs: est, net_to_seller: est == null ? null : price - concessions - est,
    earnest_money: money(form, "earnest_money"),
    inspection_days: Number(text(form, "inspection_days")) || null,
    close_on: text(form, "close_on") || null,
  });
  done();
}

export async function setOfferStatus(form: FormData) {
  const sb = await agentOnly();
  const status = text(form, "status");
  if (!["open", "approved", "countered", "declined"].includes(status)) return;
  await sb.from("offers").update({ status }).eq("id", text(form, "id"));
  done();
}

export async function deleteOffer(form: FormData) {
  const sb = await agentOnly();
  await sb.from("offers").delete().eq("id", text(form, "id"));
  done();
}

// Deal documents. Sharing changes only who can open the file; delete removes the file from storage too.
export async function setDocumentShared(form: FormData) {
  const sb = await agentOnly();
  await sb.from("deal_documents").update({ visible_to_client: text(form, "shared") === "true" }).eq("id", text(form, "id"));
  done();
}

export async function deleteDocument(form: FormData) {
  const sb = await agentOnly();
  const { data: doc } = await sb.from("deal_documents").select("storage_path").eq("id", text(form, "id")).maybeSingle();
  if (!doc) return;
  const { error } = await sb.storage.from("deal-documents").remove([doc.storage_path]);
  if (error) throw new Error(`Could not delete the file: ${error.message}`);
  await sb.from("deal_documents").delete().eq("id", text(form, "id"));
  done();
}
