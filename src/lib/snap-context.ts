import type { SupabaseClient } from "@supabase/supabase-js";
import type { MlsSettings } from "@/lib/mls";
import { say, OFFER, type Who } from "@/lib/snap-wording";

// What changes the wording around an offer for this client and this home.
export type OfferDeal = { kind: string; status: string; stage: number | null; address: string | null; listing_key: string | null };
export type OfferFor = {
  notes: string[];        // shown in a box: things to know before going further
  fine: string[];         // small print that applies
  theirs: boolean;        // it's the client's own sale, or the home they already have under contract
};

const street = (a: string | null | undefined) => (a ?? "").split(",")[0].toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

export function offerFor(l: { listing_key: string; address: string | null; agent: string | null; office: string | null }, deals: OfferDeal[], s: Pick<MlsSettings, "agent_name" | "brokerage_name">, w: Who, backup: boolean): OfferFor {
  const active = deals.filter((d) => d.status === "active");
  const isIt = (d: OfferDeal) => d.listing_key === l.listing_key || (!!street(l.address) && street(d.address) === street(l.address));
  const under = active.find((d) => d.kind === "buy" && (d.stage ?? 1) >= 3 && !isIt(d));
  const notes: string[] = [];
  if (same(l.agent, s.agent_name)) notes.push(say(OFFER.own, w));
  else if (l.office && l.office.toLowerCase().includes(s.brokerage_name.toLowerCase())) notes.push(say(OFFER.office, w));
  if (under) notes.push(say(OFFER.contract, w, { home: (under.address ?? "another home").split(",")[0] }));
  return {
    notes,
    fine: [...(backup ? [] : [say(OFFER.paperwork, w)]), ...(active.length ? [] : [say(OFFER.otherAgent, w)])],
    theirs: active.some((d) => isIt(d) && (d.kind === "sell" || (d.stage ?? 1) >= 3)),
  };
}

// The client's own deals (the database hands a client no one else's). None for the agent's own look.
export async function offerDeals(sb: SupabaseClient, contactId: string | null): Promise<OfferDeal[]> {
  if (!contactId) return [];
  const { data } = await sb.from("deals").select("kind,status,stage,address,listing_key,deal_clients!inner(contact_id)").eq("deal_clients.contact_id", contactId).eq("status", "active").limit(20);
  return (data ?? []) as unknown as OfferDeal[];
}
