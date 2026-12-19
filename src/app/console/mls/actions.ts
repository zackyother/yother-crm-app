"use server";
import { revalidatePath } from "next/cache";
import { requireAgent } from "@/lib/supabase-server";
import { hasCredentials, syncListings } from "@/lib/mls";
import { isStaging } from "@/lib/staging";

async function agentOnly() {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  return sb;
}
const t = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function saveMlsSettings(form: FormData) {
  const sb = await agentOnly();
  const url = t(form, "api_base_url");
  await sb.from("mls_settings").update({
    provider_name: t(form, "provider_name") || "ValleyMLS via SourceRE",
    api_base_url: /^https:\/\//.test(url) ? url : null,
    property_resource: t(form, "property_resource") || "Property",
    media_resource: t(form, "media_resource") || "Media",
    open_house_resource: t(form, "open_house_resource") || "OpenHouse",
    mls_name: t(form, "mls_name") || "ValleyMLS",
    agent_name: t(form, "agent_name") || "Zack Yother",
    agent_phone: t(form, "agent_phone") || "256-783-5077",
    brokerage_name: t(form, "brokerage_name") || "Capstone Realty",
    brokerage_phone: t(form, "brokerage_phone") || null,
    idx_disclaimer: t(form, "idx_disclaimer"),
    show_sold: form.get("show_sold") === "on",
    updated_at: new Date().toISOString(),
  }).eq("id", 1);
  revalidatePath("/console/mls");
}

// The feed switch. It can only go on once credentials are in Vercel and an address is saved.
export async function setFeed(form: FormData) {
  const sb = await agentOnly();
  const on = form.get("on") === "1";
  if (on) {
    const { data } = await sb.from("mls_settings").select("api_base_url").eq("id", 1).single();
    if (!data?.api_base_url || !hasCredentials()) return;
  }
  await sb.from("mls_settings").update({ feed_enabled: on, updated_at: new Date().toISOString() }).eq("id", 1);
  revalidatePath("/console/mls");
}

export async function syncNow() {
  const sb = await agentOnly();
  await syncListings(sb, { maxPages: 5 });
  revalidatePath("/console/mls");
  revalidatePath("/homes");
}

// Test copy only: clear the sample homes (they can be loaded again from supabase/seed).
export async function removeSamples() {
  const sb = await agentOnly();
  if (!isStaging()) return;
  await sb.from("listings").delete().eq("source", "sample");
  revalidatePath("/console/mls");
}
