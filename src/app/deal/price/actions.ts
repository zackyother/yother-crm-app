"use server";
import { supabaseServer } from "@/lib/supabase-server";

// A seller picks one of the prices in their report, or asks for an updated one. The database decides
// whether it's allowed right now (save_price_report, migration 0038). `seen` is the report on their
// screen, so an older page can't pick a price that's no longer offered.
export async function savePriceReport(deal: string, action: "pick" | "more", seen: string, price?: number): Promise<{ ok: true } | { error: "trouble" | "newer" }> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("save_price_report", { p_deal: deal, p_action: action, p_seen: seen, p_price: price ?? null });
  if (!error) return { ok: true };
  return { error: /newer version|not one of the prices/.test(error.message) ? "newer" : "trouble" };
}
