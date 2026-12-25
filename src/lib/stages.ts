// What each step of a sale or purchase means, in plain words, for the client hub.
// Zack's goal for the hub: clients always know what step they're on and what happens next.

const SELL_DEFAULT = ["Prep", "Listed", "Under contract", "Inspection", "Appraisal", "Closing"];
const BUY_STEPS = ["Pre-approval", "Touring", "Under contract", "Inspection", "Appraisal", "Closing"];

// Deals made before buyer steps existed got the seller's step names. A buyer should never see
// "Listed" as their step, so show buyer names when a buy deal still has the seller defaults.
export function stageNames(kind: string, names: string[] | null): string[] {
  const list = names?.length ? names : SELL_DEFAULT;
  if (kind === "buy" && list.join("|") === SELL_DEFAULT.join("|")) return BUY_STEPS;
  return list;
}

const SELL: Record<string, string> = {
  prep: "Getting your home ready: pricing, photos and paperwork, so it makes a strong first impression.",
  listed: "Your home is on the market. Showings and feedback come in, and Zack brings you every offer.",
  "under contract": "You accepted an offer. The buyer's inspection, appraisal and loan come next, and Zack tracks every deadline.",
  inspection: "The buyer's inspector checks the home. If they ask for repairs, you and Zack decide together how to answer.",
  appraisal: "The buyer's lender has the home appraised to confirm its value. After this, it's the home stretch.",
  closing: "The buyer does a final walk-through, then you sign and hand over the keys.",
};
const BUY: Record<string, string> = {
  "pre-approval": "A lender confirms your budget, so sellers take your offer seriously.",
  touring: "Touring homes that fit. Tap ♥ on homes you like in the Homes tab and Zack lines up showings.",
  "under contract": "Your offer was accepted. The inspection, appraisal and loan approval come next, and Zack tracks every deadline.",
  inspection: "An inspector checks the home top to bottom. You and Zack review the report and decide what to ask for.",
  appraisal: "Your lender has the home appraised to confirm its value while your loan moves toward final approval.",
  closing: "A final walk-through, then you sign and get your keys.",
};

export function stageHelp(kind: string, name: string | undefined): string | null {
  if (!name) return null;
  const key = name.trim().toLowerCase();
  return (kind === "buy" ? BUY : SELL)[key] ?? null;
}

// Which kind of vendor a client most likely needs at this step, so "People Zack trusts" leads
// with it (a lender while getting pre-approved, an inspector once under contract, movers at closing).
const SELL_NEED: Record<string, string> = { prep: "Handyman", listed: "Cleaning", "under contract": "Handyman", inspection: "Handyman", appraisal: "Movers", closing: "Movers" };
const BUY_NEED: Record<string, string> = { "pre-approval": "Lender", touring: "Lender", "under contract": "Home inspector", inspection: "Home inspector", appraisal: "Insurance", closing: "Movers" };
export function stageNeed(kind: string, name: string | undefined): string | null {
  if (!name) return null;
  return (kind === "buy" ? BUY_NEED : SELL_NEED)[name.trim().toLowerCase()] ?? null;
}

// A step that is the closing itself, not one that only mentions it ("Final inspection before closing",
// "Closing costs estimate", "Review the closing disclosure").
export const CLOSING_STEP = /^(?:(?:the|your|final)\s+)?closing(?:\s+(?:day|date|time|appointment|at|with|on|by)\b.*|\s*[(,:\u2013-].*)?[.!\s]*$/i;
