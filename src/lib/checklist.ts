import { CLOSING_STEP } from "@/lib/stages";

// The small "i" on a client's checklist (prototype "Your to-dos", under contract): what each step asks of
// them, and how to get ready. Agents word their own steps, so this goes by what the label says, first match
// wins, and a step nobody wrote an answer for gets no "i". `id` is an answer in answers.ts.
//
// A lot has no rooms, attic or keys, so the house answers stay off a land deal.
type Rule = { on: RegExp; sell?: string; buy?: string; land?: false };
const RULES: Rule[] = [
  { on: /earnest/i, sell: "earnest-money", buy: "earnest-money" },
  { on: /inspection (period|deadline|contingency|window)/i, sell: "inspection-period", buy: "inspection-period" },
  { on: /walk[- ]?through|^final inspection/i, sell: "walk-through-ready", buy: "walk-through-check", land: false },
  // Answering a repair request is a talk with the agent. Doing the repairs is what the answer covers.
  { on: /repair (request|addendum|negotiat)|(respond|answer|reply)\b.*repair/i },
  { on: /repair/i, sell: "agreed-repairs", land: false },
  { on: /title insurance/i },
  { on: /insurance/i, buy: "home-insurance", land: false },
  { on: /closing disclosure/i, buy: "closing-disclosure" },
  { on: /clear to close|final (loan )?approval/i, buy: "clear-to-close" },
  { on: /pre-?\s?approv/i, buy: "pre-approval" },
  { on: /loan (application|papers|paperwork|documents|approval)|apply for (the|your|a) loan|underwriting/i, buy: "loan-on-track" },
  { on: /apprais/i, sell: "appraisal-ready", buy: "appraisal", land: false },
  // One inspection by name (termite, septic, a re-check) isn't the whole-home one these answers describe.
  { on: /termite|pest|wood infest|septic|\bwell\b|radon|re-?inspect|\bcity\b|county|permit/i },
  { on: /inspect/i, sell: "inspection-ready", buy: "home-inspection", land: false },
  { on: /pay-?\s?off|mortgage info/i, sell: "payoff" },
  { on: /utilit/i, sell: "moving-mail-utilities", land: false },
  { on: /mov(e|ing)[- ]?out/i, sell: "leaving-the-home", land: false },
  { on: /\bwir(e|ing)\b|cash to close|closing (funds|money)/i, buy: "wire-fraud" },
  { on: /review\b.*\boffers?\b/i, sell: "compare-offers" },
  { on: CLOSING_STEP, sell: "closing-day", buy: "closing-day" },
  { on: /^sign at closing/i, sell: "closing-day", buy: "closing-day" },
];

export function stepAnswer(kind: string, label: string, land = false): string | null {
  const r = RULES.find((x) => x.on.test(label.trim()));
  return !r || (land && r.land === false) ? null : (kind === "buy" ? r.buy : r.sell) ?? null;
}
