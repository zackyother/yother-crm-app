// Every line a client reads in "Snap a home" and "Start an offer", in one place for the agent to
// review. {agent}, {brokerage}, {mls} and {phone} come from settings, so another agent changes no code.
export type Who = { agent: string; brokerage: string; mls: string; phone: string };
export const who = (s: { agent_name: string; brokerage_name: string; mls_name: string; agent_phone: string }): Who =>
  ({ agent: s.agent_name.split(/\s+/)[0], brokerage: s.brokerage_name, mls: s.mls_name, phone: s.agent_phone });
export const say = (line: string, w: Who, more: Record<string, string> = {}) => line.replace(/\{(\w+)\}/g, (all, k: string) => ({ ...w, ...more } as Record<string, string>)[k] ?? all);
export const telOf = (w: Who) => { const d = w.phone.replace(/\D/g, ""); return `+${d.length === 10 ? "1" : ""}${d}`; };

export const SNAP = {
  title: "Snap a home",
  hello: "Standing in front of a home?",
  helloSub: "Take a picture and see its price, its details and how to get a look inside.",
  take: "Take a picture",
  skip: "Skip the picture",
  // Shown before the phone asks, so the question makes sense when it comes up
  where: "Your phone will ask for your location. It's used once to find the listed homes around you, and it isn't saved.",
  safe: "Stay on the street or sidewalk, and never use this while driving.",
  typeLabel: "Or type the address",
  typeLike: "123 Main St",
  typeHint: "House number and street",
  computer: "This works best on your phone, in front of the home. Open Homes there and tap the camera. You can also type the address here.",
  looking: "Finding listed homes around you…",
  lookingSub: "If your phone asks for your location, tap Allow.",

  one: "Is this the home?",
  many: "Which home is it?",
  check: "These are the closest listed homes. Check the house number before you tap.",
  checkOne: "This is the closest listed home. Check the house number before you tap.",
  typed: "These match what you typed.",
  typedOne: "This matches what you typed.",
  number: "House number",
  numberMiss: "None of these is number {n}. The home may not be listed.",
  match: "Number matches",
  read: "Your picture shows number {n}, and this listed home is right by you.",
  readMiss: "Your picture looks like number {n}, but no listed home around you has that number. Pick from the closest ones, or tap None of these.",
  others: "See the other homes nearby",
  none: "None of these",

  notListed: "We don't see a listing here",
  notListedSub: "This home may not be for sale, or it may not be in this search. We only show homes that are listed, but {agent} can check on it for you.",
  askCheck: "Ask {agent} to check",
  askCheckTitle: "Ask {agent} about a home",
  askCheckBody: "Can you find out if this home is for sale? The address is ",
  again: "Try again",
  nearby: "Listed nearby",

  denied: "Your phone didn't share your location",
  deniedSub: "That's fine. Type the address below. To use your location next time, allow it for this site in your phone's settings.",
  lost: "Your phone couldn't find your location",
  lostSub: "Try again in a clear spot, or type the address below.",
  rough: "Your phone only shared a rough area",
  roughSub: "That isn't close enough to tell homes apart. Type the house number, or turn on precise location for this site and try again.",
  typeInstead: "Type the address instead",
  typing: "What's the address?",
  typingSub: "You can find it on the mailbox, the curb or the yard sign.",
  needStreet: "Add the street name too, like 515 Magnolia Crest.",
  offline: "That didn't load. Check your connection and try again.",
  badPicture: "That picture didn't open. Try taking it again.",

  yours: "Your picture",
  theirs: "Listing photo",
  onPhone: "Your picture stays on your phone unless you choose to keep it.",
  keep: "Keep my picture",
  keepSub: "Saves this home too. Only you and {agent} can see it.",
  kept: "Kept with this home",
  remove: "Delete picture",
  keepFail: "Your picture didn't save. Try again.",
  gallery: "Pictures you kept",
  notThis: "Not this home",
  more: "All photos and details",
} as const;

export const OFFER = {
  title: "Start an offer",
  intro: "This tells {agent} you're interested in this home. You'll go over the price and terms together, and {agent} writes the offer for you to sign.",
  notYet: "This isn't an offer, and it doesn't hold the home.",
  backupTitle: "Ask about a backup offer",
  backupIntro: "This home is already under contract. {agent} can find out if the seller would look at a backup offer.",
  pay: "How would you pay?",
  pays: ["Loan, pre-approved", "Loan, not yet approved", "Cash"],
  note: "Anything {agent} should know?",
  noteHint: "A good time to call, or a question about the home",
  send: "Send to {agent}",
  sent: "Sent. {agent} will get back to you soon.",
  call: "Want to talk now?",
  // Only when it applies
  paperwork: "Alabama requires a written agreement with your agent before an offer goes in. {agent} will go over it with you.",
  own: "{agent} also represents the seller of this home. Please don't share the most you'd pay until you've talked about how that works.",
  office: "{brokerage} also represents the seller of this home. Please don't share the most you'd pay until {agent} explains how that works.",
  contract: "You're already under contract on {home}. Please talk with {agent} before you go further on another home.",
  otherAgent: "Already signed with another agent? Please ask them instead.",
  preview: "You're signed in as {agent}, so nothing is sent. Clients see this same screen.",
} as const;
