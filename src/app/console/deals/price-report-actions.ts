"use server";
import { revalidatePath } from "next/cache";
import { cleanReport } from "@/lib/price-report";
import { requireAgent } from "@/lib/supabase-server";

// Sends a price report to the seller's page, takes it back, or sets the price they picked on the
// deal. Shows on their page only: nothing is texted or emailed.
export async function sendPriceReport(deal: string, action: "report" | "clear" | "use", report?: unknown): Promise<{ ok: true } | { error: string }> {
  const { sb, agent } = await requireAgent();
  if (!agent) return { error: "Sign in again." };
  const clean = action === "report" ? cleanReport(report) : null;
  if (action === "report" && !clean) return { error: "Add the range and at least one price first." };
  const { error } = await sb.rpc("send_price_report", { p_deal: deal, p_action: action, p_report: clean });
  revalidatePath("/console/deals"); revalidatePath("/deal");
  return error ? { error: "That didn't save. Refresh the page and try again." } : { ok: true };
}
