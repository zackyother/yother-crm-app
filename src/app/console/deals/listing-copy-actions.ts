"use server";
import { revalidatePath } from "next/cache";
import { cleanTips, MAX_COPY, type Tip } from "@/lib/listing-copy";
import { requireAgent } from "@/lib/supabase-server";

// Sends a description to the seller's page, or asks for (or takes back) the listing approval. Shows
// on their page only: nothing is texted or emailed.
export async function sendListingCopy(deal: string, action: "version" | "ask" | "unask", text?: string, tips?: Omit<Tip, "id">[]): Promise<{ ok: true } | { error: string }> {
  const { sb, agent } = await requireAgent();
  if (!agent) return { error: "Sign in again." };
  const { error } = await sb.rpc("send_listing_copy", { p_deal: deal, p_action: action, p_text: text?.slice(0, MAX_COPY) ?? null, p_tips: cleanTips(tips) });
  revalidatePath("/console/deals"); revalidatePath("/deal");
  return error ? { error: "That didn't save. Refresh the page and try again." } : { ok: true };
}
