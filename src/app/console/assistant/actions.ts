"use server";
import { revalidatePath } from "next/cache";
import { MODELS } from "@/lib/assistant/model";
import { DEFAULTS } from "@/lib/assistant/settings";
import { requireAgent } from "@/lib/supabase-server";

const num = (v: FormDataEntryValue | null, lo: number, hi: number, dflt: number) => { const x = Number(v); return Number.isFinite(x) && String(v ?? "").trim() ? Math.min(hi, Math.max(lo, x)) : dflt; };

export async function saveAssistant(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const words = (k: "tone" | "hand_off" | "area_note", max: number) => { const v = String(form.get(k) ?? "").trim().slice(0, max); return v && v !== DEFAULTS[k] ? v : null; };
  const model = String(form.get("model"));
  const { error } = await sb.from("assistant_settings").update({
    enabled: form.get("enabled") === "on", read_documents: form.get("read_documents") === "on", share_listings: form.get("share_listings") === "on",
    ...(MODELS.some((m) => m.id === model) ? { model } : {}),
    per_client_daily: Math.round(num(form.get("per_client_daily"), 1, 500, DEFAULTS.per_client_daily)), monthly_cost_usd: num(form.get("monthly_cost_usd"), 0, 2000, DEFAULTS.monthly_cost_usd),
    tone: words("tone", 600), hand_off: words("hand_off", 300), area_note: words("area_note", 600), updated_at: new Date().toISOString(),
  }).eq("id", 1);
  if (error) throw new Error(error.message);
  revalidatePath("/console/assistant");
}
