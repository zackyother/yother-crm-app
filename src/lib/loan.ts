// Getting pre-approved, step by step (prototype "Get pre-approved"), for a buyer in their first step. Every
// line a client reads is here with the plain rules beside it, so both can be checked without a database.
// {agent} comes from settings. General and no pick: lenders come from the agent's own list, and the client
// chooses. No upload box and no amount: taking papers and money details from clients is the agent's call.

export const LOAN = {
  title: "Get pre-approved", sub: "Sellers expect a letter with your offer",
  // The way in, on Home
  card: "Get pre-approved", cardSub: "Five short steps, and what your lender will ask for", cardGo: "See the steps",
  cardHave: "Have your pre-approval letter?", cardHaveSub: "Get it to {agent} so you're ready to make an offer",
  // The steps
  steps: "Step by step",
  kept: "Your pay stubs, bank statements and tax returns go to your lender, not here. {agent} only needs the letter.",
  lenders: "Lenders {agent} trusts", lendersSub: "Call one from here. You're free to use any lender.",
  // Once they have it
  have: "Already have your letter?", haveSub: "Tell {agent}, and you'll work out how to get it over.", haveGo: "Tell {agent}",
  haveBody: "Hi {agent}, I have my pre-approval letter. What's the best way to get it to you?",
  keepOut: "Leave your Social Security and account numbers out of texts.",
  cash: "Paying cash? You can skip the lender. Sellers usually ask for proof of funds instead, so ask {agent} what to have ready.",
  more: "More answers for buyers",
} as const;

export type LoanStep = { text: string; sub: string; tip?: { id: string; label: string } };
export const LOAN_STEPS: LoanStep[] = [
  { text: "Ask to be pre-approved", sub: "It means more to a seller than pre-qualified.", tip: { id: "pre-qualified", label: "Pre-qualified and pre-approved" } },
  { text: "Get your papers together", sub: "Photo ID, pay stubs, W-2s, bank statements.", tip: { id: "lender-papers", label: "What lenders ask for" } },
  { text: "Talk to two or three lenders", sub: "Compare their rates and fees side by side.", tip: { id: "compare-lenders", label: "Comparing lenders" } },
  { text: "Ask when you can lock your rate", sub: "Rates can change from day to day.", tip: { id: "rate-lock", label: "Rate locks" } },
  { text: "Tell {agent} when you have your letter", sub: "Then you're ready to make an offer." },
];

type Deal = { kind: string; status: string; stage: number };
// The page is open until a home is under contract. After that the lender is already on the job.
export const loanOpen = (d: Deal) => d.kind === "buy" && d.status === "active" && d.stage <= 2;

// The card on Home, only while "Pre-approval" is the step they're on. Gone once the agent ticks it on the
// checklist or the client said they're paying cash. Someone who said they have the letter gets a plain row.
export const LOAN_DONE = /pre-?\s?approv|proof of funds/i;
export function loanCard(stage: string | undefined, steps: { label: string; done: boolean }[], pre: string | null): "steps" | "have" | null {
  if (!/^pre-?\s?approv/i.test(stage?.trim() ?? "")) return null;
  if (pre === "Paying cash" || steps.some((s) => s.done && LOAN_DONE.test(s.label))) return null;
  return pre === "Yes" ? "have" : "steps";
}
