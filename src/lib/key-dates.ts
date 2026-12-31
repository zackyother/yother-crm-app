import { CLOSING_STEP } from "@/lib/stages";

// The dates under "Key dates" on a client's Home, and the ones "Add to calendar" can save: open
// checklist steps still ahead (six at most), plus the closing when no step already is one.
type Step = { id: string; label: string; due_at: string | null; done: boolean };
export type KeyDate = { id: string; label: string; at: string; closing: boolean };

export const closingDate = (steps: Step[], closingOn: string | null) => closingOn ?? steps.find((s) => CLOSING_STEP.test(s.label) && s.due_at)?.due_at ?? null;

export function keyDates(steps: Step[], closingOn: string | null, daysUntil: (v: string) => number): KeyDate[] {
  const dates = steps.filter((s): s is Step & { due_at: string } => !s.done && !!s.due_at && daysUntil(s.due_at) >= 0)
    .sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at)).slice(0, 6)
    .map((s) => ({ id: s.id, label: s.label, at: s.due_at, closing: CLOSING_STEP.test(s.label) }));
  // The closing date on the deal is the one the page counts down to. A checklist step left on an old day gives way.
  if (closingOn && daysUntil(closingOn) >= 0) for (const d of dates) if (d.closing && daysUntil(d.at) !== daysUntil(closingOn)) d.at = closingOn;
  const closing = closingDate(steps, closingOn);
  if (closing && !dates.some((s) => s.closing) && daysUntil(closing) >= 0) dates.push({ id: "closing", label: "Closing", at: closing, closing: true });
  return dates.sort((a, b) => daysUntil(a.at) - daysUntil(b.at));
}
