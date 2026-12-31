import { ALL_ANSWERS } from "@/lib/answers";
import { NEW_ADDRESS } from "@/lib/sold";
import { TZ } from "@/lib/time";

// Wording for the Client activity view (migration 0031, client_activity_report()).
export type ActEvent = { at: string; a: string; l: string | null; v: number; d: string | null };
export type ActPerson = {
  id: string; name: string; status: "in" | "signed_up" | "invited" | "none"; how: string | null;
  invited_at: string | null; signed_up_at: string | null; last_at: string | null; visits7: number; visits30: number;
  days: number[]; deals: { id: string; address: string | null; kind: string; status: string }[]; active: boolean; events: ActEvent[] | null;
};
export type ActReport = {
  totals: { invited: number; signed_in: number; week: number; week_before: number; visits: number; visits_before: number };
  since: string | null; top: { a: string; n: number; people: number }[]; people: ActPerson[];
};

// "What clients use most" names.
export const NOUN: Record<string, string> = {
  home: "Their dashboard", offers: "Offers", showings: "Showings", docs: "Documents list", document: "Opened a document", market: "Market", vendors: "People Zack trusts",
  homes: "Home search", listing: "Viewed a home", answers: "Ask Zack anything", answer: "Read an answer", form: "Questionnaire", form_sent: "Sent a questionnaire",
  text_zack: "Text Zack", call_zack: "Call Zack", vendor_call: "Called a vendor", vendor_text: "Texted a vendor", vendor_email: "Emailed a vendor",
  liked: "Saved a home", passed: "Passed on a home", saved_search: "Saved a search", tour: "Asked for a tour", offer: "Asked to start an offer", snap: "Opened the home camera", asked: "Asked a question",
};

// One line in a client's history, in plain words.
export function said(e: ActEvent): string {
  const l = e.l ?? "";
  switch (e.a) {
    case "signed_in": return "Signed in";
    case "home": return "Opened their dashboard";
    case "offers": return "Looked at offers";
    case "showings": return "Looked at their showings";
    case "docs": return "Opened the documents list";
    case "document": return `Opened ${l || "a document"}`;
    case "market": return "Checked the market";
    case "vendors": return "Looked at People Zack trusts";
    case "homes": return "Searched homes";
    case "listing": return `Viewed ${l || "a home"}`;
    case "answers": return "Opened Ask Zack anything";
    case "answer": return `Read “${ALL_ANSWERS.find((x) => x.id === l)?.q ?? l.replace(/-/g, " ")}”`;
    case "form": return "Opened their questionnaire";
    case "form_sent": return /wish list/.test(l) ? "Sent their home wish list" : "Sent their property questionnaire";
    case "text_zack": return "Tapped Text Zack";
    case "call_zack": return "Tapped Call Zack";
    case "vendor_call": return `Tapped Call for ${l}`;
    case "vendor_text": return `Tapped Text for ${l}`;
    case "vendor_email": return `Tapped Email for ${l}`;
    case "liked": return `Saved ${l || "a home"}`;
    case "passed": return `Passed on ${l || "a home"}`;
    case "saved_search": return `Saved a search: ${l}`;
    case "tour": return `Asked for a tour: “${l}”`;
    case "offer": return `Asked to start an offer: “${l}”`;
    case "snap": return "Opened the camera for a home they were in front of";
    // Approvals and drafts reach Today as a line of their own (save_listing_copy), not a question.
    case "asked": return NEW_ADDRESS.test(l) ? "Sent their new address" : /^(Approved the listing|Wrote a listing description|Wants to change the listing)/.test(l) ? l : `Asked: “${l}”`;
    default: return "Used their page";
  }
}

const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
// "Today", "Yesterday", "Mon" this week, else "Dec 13" (Central time).
export function dayName(iso: string): string {
  const day = ymd(new Date(iso));
  const ago = Math.round((Date.parse(ymd(new Date())) - Date.parse(day)) / 86400000);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-US", ago < 7 ? { timeZone: TZ, weekday: "long" } : { timeZone: TZ, month: "short", day: "numeric" });
}
export const lastOn = (iso: string) => `Last on ${dayName(iso).replace(/^(Today|Yesterday)$/, (x) => x.toLowerCase())}, ${clock(iso)}`;

// Their history as visits, newest first, each read in the order it happened.
export function visitsOf(events: ActEvent[] | null): { at: string; items: ActEvent[] }[] {
  const by = new Map<number, ActEvent[]>();
  for (const e of events ?? []) by.set(e.v, [...(by.get(e.v) ?? []), e]);
  return [...by.entries()].sort((a, b) => b[0] - a[0]).map(([, items]) => {
    const inOrder = [...items].reverse();
    return { at: inOrder[0].at, items: inOrder };
  });
}

// Where someone stands, and what that means in a line.
export const STAND: Record<ActPerson["status"], string> = { in: "Signed in", signed_up: "Signed up", invited: "Invited", none: "Not invited" };
export function standLine(p: ActPerson): string {
  if (p.status === "signed_up") return "Agreed to texts, hasn’t opened their page yet";
  if (p.status === "invited") {
    const when = p.invited_at ? ` ${dayName(p.invited_at).replace(/^(Today|Yesterday)$/, (x) => x.toLowerCase())}` : "";
    return p.how === "link" ? "Sign-up link made, not used yet" : p.how === "form" ? `Filled out the sign-up${when}, hasn’t replied YES` : `Invited by ${p.how === "email" ? "email" : "text"}${when}, hasn’t opened it`;
  }
  return "No page link sent yet";
}
