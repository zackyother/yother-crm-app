// Recommended vendors: the kinds Zack can file someone under (matches the database check).
export const VENDOR_CATEGORIES = [
  "Lender", "Home inspector", "Insurance", "Title / Attorney", "Surveyor", "Movers", "HVAC", "Roofing",
  "Plumbing", "Electrical", "Handyman", "Cleaning", "Landscaping", "Pest control", "Other",
] as const;

// A sensible first guess from the contact's CRM type, so marking a lender takes one tap.
export function guessCategory(type: string | null | undefined): string {
  if (type === "Lender") return "Lender";
  if (type === "Title / Attorney") return "Title / Attorney";
  return "Other";
}
