"use server";
import { revalidatePath } from "next/cache";
import { requireAgent } from "@/lib/supabase-server";

// Create a deal or update where it stands. Only you can run these.
export async function saveDeal(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const id = String(form.get("id") ?? "");
  const row = {
    kind: String(form.get("kind") ?? "sell"),
    address: String(form.get("address") ?? ""),
    price: form.get("price") ? Number(form.get("price")) : null,
    stage: Number(form.get("stage") ?? 1),
    next_deadline_label: String(form.get("next_deadline_label") ?? "") || null,
    next_deadline_at: form.get("next_deadline_at") ? new Date(String(form.get("next_deadline_at"))).toISOString() : null,
    latest_update: String(form.get("latest_update") ?? "") || null,
    latest_update_at: form.get("latest_update") ? new Date().toISOString() : null,
    closing_on: String(form.get("closing_on") ?? "") || null,
  };
  let dealId = id;
  if (id) await sb.from("deals").update(row).eq("id", id);
  else dealId = (await sb.from("deals").insert(row).select("id").single()).data!.id;
  const client = String(form.get("contact_id") ?? "");
  if (client) await sb.from("deal_clients").upsert({ deal_id: dealId, contact_id: client });
  revalidatePath("/console/deals");
}
