// Every line a buyer reads on Tours and Your offers, in one place for the agent to review.
// {agent} and {home} are filled in, so another agent changes no code.
export const TOURS = {
  title: "Tours",
  sub: "{agent} schedules and tours with you",
  next: "Coming up",
  open: "On your list",
  past: "Earlier",
  set: "Scheduled",
  waiting: "No time yet",
  meet: "{agent} will meet you at the home.",
  from: "{agent}'s note",
  change: "Need a different time?",
  changeBody: "Hi {agent}, can we change my tour of {home}?",
  pastAsk: "Tell {agent} what you thought",
  pastBody: "Hi {agent}, about the homes we toured: ",
  empty: "No tours yet",
  emptySub: "Tap the heart on homes you like and {agent} lines up the showings. Your times show up here.",
  emptySubNoHomes: "Tell {agent} which homes you'd like to see. Your times show up here.",
  emptyBody: "Hi {agent}, I'd like to see a home: ",
};

export const OFFERS = {
  title: "Your offers",
  sub: "Every offer and counteroffer in one place",
  yours: "Your offer",
  noHome: "Home not named yet",
  past: "Earlier offers",
  shield: "{agent} writes and negotiates every offer for you. Nothing is sent or agreed to without your OK.",
  empty: "No offers yet",
  emptySub: "When you find the one, {agent} writes the offer with you. You can follow it here from the day it goes to the seller.",
  talk: "Talk it over with {agent}",
  talkBody: "Hi {agent}, about my offer on {home}: ",
  talkBodyPlain: "Hi {agent}, about my offer: ",
  startBody: "Hi {agent}, I have a question about making an offer: ",
  counter: "The seller countered",
  counterSub: "{agent} will go over their terms with you. You can accept, counter back or walk away, and nothing is agreed to until you say so.",
  took: "The seller said yes",
  tookSub: "Your key dates and next steps are on Home.",
};

// What each saved status means to the person who made the offer.
export const OFFER_STATE: Record<string, { word: string; tone: "wait" | "ok" | "off"; steps: { text: string; done: boolean }[] }> = {
  open: { word: "With the seller", tone: "wait", steps: [{ text: "Sent to the seller", done: true }, { text: "Waiting for their answer", done: false }] },
  countered: { word: "Seller countered", tone: "wait", steps: [{ text: "Sent to the seller", done: true }, { text: "Seller countered", done: true }, { text: "Your decision", done: false }] },
  approved: { word: "Accepted", tone: "ok", steps: [{ text: "Sent to the seller", done: true }, { text: "Seller accepted", done: true }] },
  declined: { word: "Didn't work out", tone: "off", steps: [] },
};

// The "i" beside each term, from the buyer's side. The full answers are in src/lib/answers.ts.
export const TERM_TIPS = {
  earnest: { id: "earnest-money", label: "Earnest money", lines: [
    "A deposit you make once the offer is accepted, to show you're serious. It's held in a trust account and counts toward your costs at closing.",
    "If you back out for a reason the contract allows, like the inspection or financing, you usually get it back. If you back out without one, the seller may keep it.",
  ] },
  costs: { id: "seller-paid-costs", label: "Seller pays toward your costs", lines: [
    "Money you've asked the seller to put toward your closing costs, so you bring less to closing.",
    "It comes out of what the seller takes home, so they weigh it along with the price. Loan programs limit how much a seller can pay.",
  ] },
  inspection: { id: "inspection-period", label: "Inspection period", lines: [
    "The number of days you have, after the contract is signed, to get the home inspected.",
    "In that window you can usually ask for repairs or a credit, accept the home as it is, or cancel under the contract's terms. Once it ends, those choices narrow.",
  ] },
  closing: { id: "closing-date", label: "Closing date", lines: [
    "The day the purchase is set to finish: papers are signed, money changes hands and the deed is recorded with the county.",
    "You usually get the keys at closing unless the contract says otherwise.",
  ] },
};
