import { steers, areaTopics } from "@/lib/assistant/rules";
import type { Answers } from "@/lib/forms";

// Listing description and listing approval (migration 0035, deals.listing_copy), for a sale that
// isn't on the MLS yet. The database keeps the order: agent's version, client's okay, agent asks for
// the listing approval, client approves the listing. This file reads that record, holds the wording
// ({agent}, {mls} come from settings, see say() in snap-wording.ts) and applies suggestions.

export type Tip = { id: string; note: string; words: string; swap: string };
type Said = { text: string; at: string };
export type ListingCopy = {
  draft: Said | null;
  sent: Said | null;
  agent: (Said & { tips: Tip[] }) | null;
  approved: (Said & { changed: boolean }) | null;
  ask: { at: string } | null;
  listing: (Said & { price: number }) | null;
};
export const MAX_COPY = 4000;

const str = (v: unknown) => (typeof v === "string" ? v : "");
const rec = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

// Keeps what a suggestion may hold. Used on what the console sends and on everything read back.
export function cleanTips(raw: unknown): Tip[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 6).map((x, i) => {
    const o = rec(x) ?? {};
    return { id: `t${i}`, note: str(o.note).trim().slice(0, 200), words: str(o.words).trim().slice(0, 400), swap: str(o.swap).trim().slice(0, 200) };
  }).filter((t) => t.note && t.words);
}

export function readCopy(raw: unknown): ListingCopy {
  const o = rec(raw) ?? {};
  const said = (k: string): Said | null => { const r = rec(o[k]); return r && str(r.at) ? { text: str(r.text), at: str(r.at) } : null; };
  const agent = said("agent"), approved = said("approved"), listing = said("listing"), ask = said("ask");
  return {
    draft: said("draft"), sent: said("sent"),
    agent: agent && { ...agent, tips: cleanTips(rec(o.agent)?.tips) },
    approved: approved && { ...approved, changed: rec(o.approved)?.changed === true },
    ask: ask && { at: ask.at },
    listing: listing && { ...listing, price: Number(rec(o.listing)?.price) },
  };
}

// The wording on the client's screen: their own unsent changes first, then the agent's version,
// then what they sent.
export const workingText = (c: ListingCopy) => c.approved?.text ?? c.draft?.text ?? c.agent?.text ?? c.sent?.text ?? "";

// An approval counts only for the price they were shown. A new price asks again.
export const listingApproved = (c: ListingCopy, price: number | null) => !!c.listing && price != null && c.listing.price === Number(price);
export const listingReady = (c: ListingCopy, price: number | null) => !!c.approved && !!c.ask && price != null;

// Puts a suggestion's words in: in place of the words it replaces when they're there, else at the end.
export function applyTip(text: string, t: Tip): string {
  const at = t.swap ? text.toLowerCase().indexOf(t.swap.toLowerCase()) : -1;
  if (at >= 0) return text.slice(0, at) + t.words + text.slice(at + t.swap.length);
  const body = text.trimEnd();
  return body ? `${body}${/[.!?]$/.test(body) ? "" : "."} ${t.words}` : t.words;
}
export const tipIsIn = (text: string, t: Tip) => text.toLowerCase().includes(t.words.toLowerCase());

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const n = (v: unknown) => { const x = Number(str(v).replace(/,/g, "")); return x > 0 ? x : 0; };

// "4 bd · 2.5 ba · 2,380 sf" from the questionnaire.
export function factLine(a: Answers): string {
  const baths = n(a.fb) + n(a.hb) * 0.5;
  if (a.ptype === "Land") return a.acres ? `${str(a.acres).replace(/\s*acres?$/i, "")} acres` : "";
  return [n(a.beds) && `${n(a.beds)} bd`, baths && `${baths} ba`, n(a.sf) && `${n(a.sf).toLocaleString("en-US")} sf`].filter(Boolean).join(" · ");
}

// A plain first draft from what the seller already told us, so nobody starts at a blank box. Only
// their own answers, in their own words where they typed them. Nothing is made up.
export function starterFrom(a: Answers): string {
  const say: string[] = [];
  const beds = n(a.beds), fb = n(a.fb), hb = n(a.hb), sf = n(a.sf);
  const place = str(a.sub).trim() ? `in ${str(a.sub).trim()}` : str(a.city).trim() ? `in ${str(a.city).trim()}` : "";
  if (a.ptype === "Land") say.push([str(a.acres).trim() ? `${str(a.acres).trim().replace(/\s*acres?$/i, "")} acres` : "Land", place].filter(Boolean).join(" ") + ".");
  else if (beds) {
    const baths = fb ? `${fb} full bath${fb > 1 ? "s" : ""}${hb ? ` and ${hb} half bath${hb > 1 ? "s" : ""}` : ""}` : "";
    say.push(`${beds} bedroom${beds > 1 ? "s" : ""}${baths ? `, ${baths}` : ""}${sf ? `, about ${sf.toLocaleString("en-US")} heated sq ft` : ""}${place ? ` ${place}` : ""}.`);
  }
  const feats = [a.garage && !["None", "Carport"].includes(str(a.garage)) ? `${str(a.garage)} garage` : a.garage === "Carport" ? "carport" : "",
    ...(Array.isArray(a.feat) ? a.feat.map((f) => (f === "Deck / patio" ? "deck or patio" : f === "Workshop / shed" ? "workshop or shed" : f === "Primary on main" ? "primary bedroom on the main level" : f.toLowerCase())) : [])].filter(Boolean);
  if (feats.length) { const f = list(feats); say.push(`Features include ${/^\d/.test(f) ? `a ${f}` : f}.`); }
  if (str(a.acres).trim() && a.ptype !== "Land") say.push(`The lot is about ${str(a.acres).trim().replace(/\s*acres?$/i, "")} acres.`);
  const own = (v: unknown) => { const t = str(v).trim(); return t && !/[.!?]$/.test(t) ? `${t}.` : t; };
  if (own(a.upd)) say.push(`Recent updates: ${own(a.upd)}`);
  if (own(a.love)) say.push(own(a.love));
  return say.join(" ").slice(0, MAX_COPY);
}

// Words worth a second look before a description goes on the MLS. A prompt to check, not a ruling:
// fair housing law (42 U.S.C. 3604(c)) bars wording that points to who should live there, and most
// MLSs keep contact details and links out of the public description.
const LOOK: { why: string; re: RegExp }[] = [
  { why: "says who should live there", re: /\b(?:(?<!single[- ])famil(?:y(?! room)|ies)|kids?|children|bachelor|newlyweds?|couples?|singles|empty[- ]nesters?|retire(?:es|ment|d)|seniors?|mature(?! (?:trees?|oaks?|pines?|landscap|shade|hardwoods?|plant))|adults?|young professionals?|students?)\b/gi },
  { why: "describes the neighbors or the area", re: /\b(?:safe|low crime|exclusive|private community|integrated|traditional neighborhood|desirable (?:area|neighborhood))\b/gi },
  { why: "names a place of worship", re: /\b(?:church(?:es)?|synagogues?|temples?|mosques?|parish)\b/gi },
  { why: "is about ability", re: /\b(?:able[- ]bodied|handicap(?:ped)?|disabled|walking distance|wheelchair)\b/gi },
  { why: "is an opinion about schools", re: /\b(?:good|great|best|top(?:[- ]rated)?|excellent|desirable|award[- ]winning) (?:\w+ )?schools?\b/gi },
  { why: "is contact information or a link", re: /(?:\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b|[\w.+-]+@[\w-]+\.\w+|\bhttps?:\/\/\S+|\bwww\.\S+)/gi },
];
export function lookTwice(text: string): { words: string; why: string }[] {
  const out = new Map<string, string>();
  for (const { why, re } of LOOK) for (const m of text.match(re) ?? []) if (!out.has(m.toLowerCase())) out.set(m.toLowerCase(), why);
  if (!out.size && (steers(text) || areaTopics(text).some((t) => t !== "schools"))) out.set("a phrase about the area", "may point to who lives there");
  return [...out].map(([words, why]) => ({ words, why }));
}

export const COPY = {
  title: "Listing description",
  subWrite: "You write · {agent} suggests · you decide",
  subApprove: "{agent} writes · you approve",
  yours: "Your draft",
  theirs: "{agent}'s draft",
  placeholder: "What would you want a buyer to know? A few sentences is plenty.",
  writeHint: "Want a head start? {agent} writes the final version, so this is optional. Say in your own words what makes your home stand out.",
  starter: "Start from my questionnaire",
  tips: "Quick changes you can make",
  tipsSub: "Tap Apply on any you like",
  apply: "Apply", applied: "Applied",
  review: "{agent} does a final check before it goes into {mls}.",
  sentNote: "You sent this to {agent} {date}. You'll get {agent}'s version back here to approve.",
  newNote: "{agent} wrote this for your listing {date}. Change any words you like, then approve it.",
  send: "Send to {agent}", sendAgain: "Send again", approve: "Approve & send to {agent}",
  sentTitle: "Sent to {agent}", sentBody: "{agent} uses it to write your listing. You'll see that version here to approve.",
  okTitle: "You approved this description", okBody: "Approved {date}. Next, {agent} gets the full listing ready for you to approve.",
  okAsk: "Approved {date}. The full listing is ready for you to look over.",
  okDone: "Approved {date}, and so is your listing. If you make a change now, you'll approve both again.",
  change: "Make a change",
  back: "Back to my dashboard",
  trouble: "That didn't go through. Check your connection and try again, or text {agent} at {phone}.",
  newer: "There's a newer version of this. Reload the page to see it.",

  goTitle: "Approve your listing",
  goSub: "Last step before {agent} takes it live",
  checklist: "Your checklist",
  preview: "Listing preview",
  noText: "Your description shows up here once you approve it.",
  noPrice: "Price not set yet",
  goNote: "Nothing goes live until you approve it here. After that, {agent} does a final check and puts it on {mls}.",
  wait: "{agent} is still getting this ready. You'll see a card on your dashboard when it's time to approve.",
  goButton: "Approve my listing",
  sheetTitle: "Approve your listing?",
  sheetBody: "This gives {agent} the go-ahead to put your home on {mls} at this price, with this description. Change your mind before it's live? Just text {agent}.",
  sheetNo: "Not yet", sheetYes: "Yes, approve it",
  goneTitle: "You approved your listing",
  goneBody: "Approved {date} at {price}. {agent} does a final check, then puts it on {mls}.",
  priceMoved: "The price changed since you approved this, from {old} to {price}. Please look it over again.",

  cardDesc: "Approve {agent}'s description", cardDescSub: "Read it, change any words you like, and approve it",
  cardGo: "Approve your listing", cardGoSub: "See it the way buyers will, then give {agent} the go-ahead",
  readOnly: "read only, nothing is saved",
} as const;
