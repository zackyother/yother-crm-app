// The seller's wrap-up (prototype "Sold!"): what happens after signing, a moving checklist, and where to
// send mail next. Every line a client reads is here, plain functions beside them, so both can be
// checked without a database. {agent} and {phone} come from settings, {closer} is the closing company on the
// accepted offer.

export const SOLD = {
  title: "Sold!", titleSoon: "After closing",
  sub: "Your wrap-up after closing", subSoon: "What's coming, and what to start now",
  // The way in, on Home
  card: "You're sold! Open your wrap-up", cardSub: "Closing statement, moving checklist and your new address", cardSubLand: "Closing statement and your last to-dos",
  cardLater: "Your sale wrap-up", cardLaterSub: "Your closing statement and your file", cardSoon: "After closing: your wrap-up", cardSoonSub: "Start your moving checklist now", cardSoonSubLand: "What happens after you sign",
  // The top card
  badge: "Sold", badgeSoon: "Coming up",
  hello: "Congratulations! Your home is sold.", helloLand: "Congratulations! Your land is sold.",
  helloSoon: "Get a head start on your move.", helloSoonLand: "You're almost there.", soon: "This page fills in once your sale closes. The checklist below is worth starting now.", soonLand: "This page fills in once your sale closes.",
  closed: "Closed {date}", accepted: "Accepted offer: {price}",
  // What happens after you sign
  after: "What happens after you sign",
  signed: "You signed at closing", sign: "You sign at closing", signSub: "{agent} confirms the time and place",
  paid: "{Closer} pays off any mortgage and sends your proceeds", paidSub: "The way you set it up at closing",
  deed: "The deed is recorded with the county", deedSub: "{Closer} takes care of it",
  filed: "Your closing statement goes in your documents", filedIn: "It's there now", filedSub: "{agent} adds it here",
  cantSee: "This page can't see your money move. To check on it, call {closer}.",
  theCloser: "the closing company",
  // Closing statement
  statement: "Your closing statement", statementIn: "Every dollar in your sale, line by line. Keep a copy with your tax records.", statementGo: "Open the full statement",
  statementNot: "Not in yet", statementNotSub: "{agent} adds it here once {closer} sends it.", statementAsk: "Ask {agent} for it", statementAskBody: "Hi {agent}, could you add my final closing statement to my page? ",
  // Protect your proceeds
  wire: "Protect your proceeds", wireBody: "If anyone emails or texts to change where your money goes, don't reply. Call {closer} at a number you already know.",
  // Moving checklist
  moving: "Your moving checklist", movingLand: "Your last to-dos", done: "{n} of {all} done", kept: "Your checks are saved on this device.", more: "More answers for sellers",
  // New address
  where: "Where should {agent} reach you?", whereSub: "Share your new address so {agent} can keep in touch after the move. The post office is separate: they need to hear it from you too.",
  street: "New street address", streetLike: "55 New Home Ln", city: "City, state and ZIP", cityLike: "Madison, AL 35758", date: "Move date (if you know it)",
  send: "Send to {agent}", sending: "One moment…", readOnly: "Read only in View as client",
  has: "Your new address", hasTag: "With {agent}", hasSub: "Sent {date}. You can change it anytime.", change: "Change it", keep: "Keep this one", moves: "Moving {date}",
  needStreet: "Add your new street address first.", needCity: "Add the city, state and ZIP.", badDate: "Check the move date.",
  tooMany: "You've sent a lot today. Text {agent} at {phone} instead.", trouble: "That didn't go through. Try again, or text {agent} at {phone}.",
  // Yours for life
  life: "Yours for life", lifeHead: "This page stays with you after you move.", lifeSub: "Ask a real estate question anytime, start your next move, or introduce a friend.",
  ask: "Ask {agent} anything", next: "Buying your next home? Text {agent}", nextBody: "Hi {agent}, I'm thinking about my next home: ",
  // Your file
  file: "Your file, kept for you", docs: "Your documents", story: "Everything that's happened",
} as const;

export type Move = { id: string; text: string; tip?: string };
export const MOVING: Move[] = [
  { id: "mail", text: "Set up mail forwarding with the post office", tip: "moving-mail-utilities" },
  { id: "addr", text: "Give your new address to your bank, employer, insurance and subscriptions" },
  { id: "util", text: "Transfer or end the utilities at your old home" },
  { id: "keys", text: "Leave keys, garage remotes, codes and manuals for the buyer" },
  { id: "meter", text: "Take a picture of the utility meters on your way out" },
  { id: "ins", text: "Call your insurance agent about your old home's policy once the sale closes" },
  { id: "esc", text: "Ask your lender about any money left in your escrow account", tip: "escrow-refund" },
  { id: "tax", text: "Keep your closing statement with your tax records, and watch for tax forms about the sale early next year. A tax professional can answer tax questions." },
];
// Nobody moves out of a lot.
export const MOVING_LAND: Move[] = [
  { id: "keys", text: "Hand over gate keys and codes, if there are any" },
  { id: "ins", text: "End any insurance or utilities you kept on the land once the sale closes" },
  { id: "tax", text: "Keep your closing statement with your tax records, and watch for tax forms about the sale early next year. A tax professional can answer tax questions." },
];
export const movingFor = (land: boolean) => (land ? MOVING_LAND : MOVING);

type Deal = { kind: string; status: string; stage: number };
// Open once a sale is under contract, so the checklist helps before the move, and for good after it.
export const wrapOpen = (d: Deal) => d.kind === "sell" && (d.status === "closed" || (d.status === "active" && d.stage >= 3));

// The first weeks, while money, deeds and scammers are still on the move. With no closing date in, it
// counts as just closed: the warning about proceeds is the last thing to leave out.
const within = (days: number) => (closedOn: string | null, today: string): boolean =>
  !closedOn || Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${closedOn.slice(0, 10)}T12:00:00Z`)) / 86_400_000) <= days;
export const justClosed = within(45);
// About half a year, while a move is still going on. After that the page is the statement and the file.
export const stillMoving = within(180);

// "Thu, Dec 17", with the year once it's a different one.
export const niceDay = (ymd: string, today: string) =>
  new Date(`${ymd.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", ...(ymd.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) });

// The seller's final statement among their papers, newest first. Not an estimate, and not the buyer's.
export const closingStatement = <T extends { label: string }>(docs: T[]): T | null =>
  docs.find((d) => /\b(closing|settlement)\s+statement\b|\bhud-?1\b/i.test(d.label) && !/estimat|prelim|draft|buyer|purchaser|borrower/i.test(d.label)) ?? null;

export const wrapWords = (line: string, closer: string | null) => {
  const c = closer?.trim() || SOLD.theCloser;
  return line.replace("{closer}", () => c).replace("{Closer}", () => c[0].toUpperCase() + c.slice(1));
};

// ---- The new address -------------------------------------------------------------------------
// It travels as one line on the agent's Today list, the same way a client's questions do, and is read
// back from there. So it needs no new place in the database.
const START = "Sent you their new address after selling ";
const SPLIT = " · moving ";
export const NEW_ADDRESS = new RegExp(`^${START}`);
export type NewAddress = { where: string; moving: string | null };
const tidy = (s: unknown, max: number) => String(s ?? "").replace(/[\s·"“”<>]+/g, " ").trim().slice(0, max).trim();

export function checkAddress(input: { street: unknown; city: unknown; moving: unknown }, today: string): NewAddress | { problem: "needStreet" | "needCity" | "badDate" } {
  const street = tidy(input.street, 120).replace(/,+$/, ""), city = tidy(input.city, 80), moving = String(input.moving ?? "").trim();
  if (street.length < 4 || !/[a-z]/i.test(street)) return { problem: "needStreet" };
  if (city.length < 2 || !/[a-z]/i.test(city)) return { problem: "needCity" };
  if (moving) {
    const at = /^\d{4}-\d{2}-\d{2}$/.test(moving) ? new Date(`${moving}T12:00:00Z`) : null;
    if (!at || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== moving) return { problem: "badDate" };
    // A year either way of today. Anything else is a slip of the finger.
    if (Math.abs(at.getTime() - Date.parse(`${today}T12:00:00Z`)) > 366 * 86_400_000) return { problem: "badDate" };
  }
  return { where: `${street}, ${city}`, moving: moving || null };
}
export const addressLine = (sold: string, a: NewAddress, today: string) => `${START}${sold}: ${a.where}${a.moving ? `${SPLIT}${niceDay(a.moving, today)}` : ""}`;
export function readAddress(line: string, sold: string): NewAddress | null {
  const start = `${START}${sold}: `;
  if (!line.startsWith(start)) return null;
  const [where, moving] = line.slice(start.length).split(SPLIT);
  return where ? { where, moving: moving ?? null } : null;
}
