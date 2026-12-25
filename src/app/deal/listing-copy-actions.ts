"use server";
import { MAX_COPY } from "@/lib/listing-copy";
import { supabaseServer } from "@/lib/supabase-server";

type Out = { ok: true } | { error: "trouble" | "newer" };

// Everything a client can do with their listing: keep a draft, send it, approve the description, ask
// to change it, approve the listing. The database decides whether it's allowed right now
// (save_listing_copy, migration 0035). `seen` is the agent's version on their screen, so an older
// page can't approve wording that has since changed.
export async function saveListingCopy(deal: string, action: "save" | "send" | "approve" | "change" | "approve_listing", seen: string | null, text?: string, price?: number | null): Promise<Out> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("save_listing_copy", { p_deal: deal, p_action: action, p_text: text?.slice(0, MAX_COPY) ?? null, p_seen: seen, p_price: price ?? null });
  if (!error) return { ok: true };
  return { error: /newer version/.test(error.message) ? "newer" : "trouble" };
}
