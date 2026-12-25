import type { SupabaseClient } from "@supabase/supabase-js";

// A seller's showings, as seller_showings() returns them (migration 0032): booked and not cancelled,
// newest first, with feedback only where Zack has shared it.
export type SharedFeedback = { interest: string | null; experience: string | null; price: string | null; rating: number | null; comment: string | null };
export type SellerShowing = { at: string; ends: string | null; feedback: SharedFeedback | null };
export type SellerShowings = { past: SellerShowing[]; next: SellerShowing[]; shared: SellerShowing[]; since: string | null; sample: boolean };

// Null when Zack has switched it off for this seller, or where the database doesn't have showings yet.
export async function sellerShowings(sb: SupabaseClient, dealId: string): Promise<SellerShowings | null> {
  const { data, error } = await sb.rpc("seller_showings", { p_deal: dealId });
  if (error || !data) return null;
  const { items, sample } = data as { items: SellerShowing[]; sample: boolean };
  const now = Date.now();
  const past = items.filter((s) => new Date(s.at).getTime() <= now);
  return { past, next: items.filter((s) => new Date(s.at).getTime() > now).reverse(), shared: past.filter((s) => s.feedback), since: past.length ? past[past.length - 1].at : null, sample };
}

// The Showings tab has a place while the home is on the market (it's on the MLS or has showings
// already). Under contract the showings are history, so a card on Home leads to them instead.
export const showingsInBar = (d: { kind: string; status: string; stage: number; mls_number?: string | null }, s: SellerShowings | null) =>
  !!s && d.kind === "sell" && d.status === "active" && d.stage === 2 && (!!d.mls_number || s.past.length + s.next.length > 0);

// "2 said too high, 1 said just right", most common answer first.
export function tally(values: (string | null)[]): string | null {
  const n = new Map<string, number>();
  for (const v of values) if (v) n.set(v.toLowerCase(), (n.get(v.toLowerCase()) ?? 0) + 1);
  return n.size ? [...n.entries()].sort((a, b) => b[1] - a[1]).map(([v, c]) => `${c} said ${v}`).join(", ") : null;
}
export const average = (values: (number | null)[]) => {
  const v = values.filter((x): x is number => x != null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};
