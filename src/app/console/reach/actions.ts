"use server";
import { revalidatePath } from "next/cache";
import { requireAgent } from "@/lib/supabase-server";

const SOURCES = ["Zillow", "Realtor.com", "Homes.com", "Instagram", "Facebook", "Other"];
const int = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/[,\s]/g, "");
  return s === "" || Number.isNaN(Number(s)) ? null : Math.max(0, Math.round(Number(s)));
};

// Add or correct one day's numbers by hand (e.g. Instagram until a social connector is set up).
// Same function the nightly email routine uses, so a hand entry and an email for the same day
// and site never double count.
export async function saveReachDay(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const address = String(form.get("address") ?? "").trim();
  const source = String(form.get("source") ?? "");
  const day = String(form.get("stat_date") ?? "");
  if (!address || !SOURCES.includes(source) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Pick a site and a date");
  const { error } = await sb.rpc("record_listing_stat", {
    p_address: address, p_source: source, p_date: day, p_views: int(form.get("views")) ?? 0,
    p_saves: int(form.get("saves")), p_shares: int(form.get("shares")), p_origin: "manual", p_ref: null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/console/deals"); revalidatePath("/console/listings"); revalidatePath("/deal");
}

export async function setShowReach(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const { error } = await sb.from("deals").update({ show_reach: form.get("show") === "1" }).eq("id", String(form.get("deal_id")));
  if (error) throw new Error(error.message);
  revalidatePath("/console/deals"); revalidatePath("/deal");
}
