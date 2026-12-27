import type { SupabaseClient } from "@supabase/supabase-js";
import { toursInBar } from "./buying";

// Which purchase the Tours tab opens, for the screens that aren't about one deal (home search,
// answers). A client's sign-in only reads their own list. The agent's reads everyone's, so those
// screens don't use it for him. A failed read just leaves the tab off. Home still leads to Tours.
export async function toursDeal(sb: SupabaseClient): Promise<string | null> {
  const { data } = await sb.from("deal_homes").select("deal_id,deals(kind,status,stage)").order("deal_id").limit(100);
  type Row = { deal_id: string; deals: { kind: string; status: string; stage: number } | null };
  return ((data ?? []) as unknown as Row[]).find((h) => toursInBar(h.deals, 1))?.deal_id ?? null;
}
