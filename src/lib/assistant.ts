import type { SupabaseClient } from "@supabase/supabase-js";
import { searchListings, shownAddress, type Criteria } from "@/lib/mls";

// Hooks for the planned AI assistant (by text and inside a client's page). They read only from
// our own listings table, through the signed-in client's database access, so the assistant can
// never show more than the client could see on the Homes tab. Not wired to a model yet.
//
// House rules the assistant will follow (from the plan):
// - A value answer is an estimate, says so, and points to Zack for a full market analysis.
// - No home value when the listing's seller opted out (internet_automated_valuation_display_yn).
// - Every listing it names carries the listing brokerage credit.
// - Fair housing: no steering on schools, crime or who lives in an area.

export const ASSISTANT_TOOLS = [
  {
    name: "find_homes",
    description: "Find homes for sale near Huntsville, AL that match a client's request.",
    input_schema: {
      type: "object",
      properties: {
        area: { type: "string", description: "City, neighborhood or ZIP" },
        min_price: { type: "number" }, max_price: { type: "number" },
        beds: { type: "number" }, baths: { type: "number" },
      },
    },
  },
  {
    name: "recent_sales",
    description: "Recent sold homes in an area, with the middle price and price per square foot.",
    input_schema: { type: "object", properties: { area: { type: "string" } }, required: ["area"] },
  },
] as const;

export async function findHomes(db: SupabaseClient, input: { area?: string; min_price?: number; max_price?: number; beds?: number; baths?: number }) {
  const c: Criteria = { area: input.area, minPrice: input.min_price, maxPrice: input.max_price, beds: input.beds, baths: input.baths };
  const homes = await searchListings(db, c, 8);
  return homes.map((h) => ({
    address: shownAddress(h), price: h.list_price, beds: h.bedrooms_total, baths: h.bathrooms_total_integer,
    sqft: h.living_area, status: h.standard_status, link: `/homes/${encodeURIComponent(h.listing_key)}`,
    credit: h.list_office_name ? `Listing courtesy of ${h.list_office_name}` : null, sample: h.source === "sample",
  }));
}

export async function recentSales(db: SupabaseClient, area: string) {
  const homes = await searchListings(db, { area, status: "Closed" }, 25);
  const prices = homes.map((h) => Number(h.close_price ?? h.list_price)).filter(Boolean).sort((a, b) => a - b);
  const ppsf = homes.filter((h) => h.living_area && (h.close_price ?? h.list_price)).map((h) => Number(h.close_price ?? h.list_price) / Number(h.living_area));
  return {
    count: homes.length,
    median_price: prices.length ? prices[Math.floor((prices.length - 1) / 2)] : null,
    avg_price_per_sqft: ppsf.length ? Math.round(ppsf.reduce((a, b) => a + b, 0) / ppsf.length) : null,
    note: "Estimate from recent MLS sales only. Zack can do a full market analysis.",
  };
}
