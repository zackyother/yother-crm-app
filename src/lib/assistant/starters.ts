// Which questions to offer first. Built from what is really on the client's page, so nobody is
// offered a question the assistant would have to answer with "that isn't there". Someone buying is
// never offered showings, and a date is only offered once it's set.

export type DealFacts = {
  id: string; kind: string; closed: boolean;
  underContract: boolean;
  price: number | null;                 // purchase price, or what the home sold for
  closing: string | null;               // still to come (or the day it closed)
  inspection: string | null;            // an inspection date still ahead
  offers: number; papers: number;
  showings: { past: number; next: number; shared: number } | null;   // sellers only
};

export function dealStarters(d: DealFacts): string[] {
  const sell = d.kind === "sell", s = sell && !d.closed ? d.showings : null;
  const list: (string | false | null | 0 | undefined)[] = d.closed
    ? [d.price && (sell ? "What did my home sell for?" : "What was my purchase price?"), d.closing && "When did I close?", d.papers && "What documents do I have?", !sell && "Do I need to file for a homestead exemption?"]
    : sell
      ? d.underContract
        ? [d.price && "What's my sale price?", d.inspection && "When is the inspection?", d.closing && "When is closing?", s?.past && "How many showings did I have?", "What happens next?", d.papers && "What documents do I have?"]
        : [s?.past && "How many showings have I had?", s?.shared && "What did buyers say?", s?.next && "When is my next showing?", d.offers && "What offers do I have?", "What happens next?", d.papers && "What documents do I have?", "How do we pick a list price?"]
      : d.underContract
        ? [d.price && "What's my purchase price?", d.inspection && "When is the inspection?", d.closing && "When is closing?", "What happens next?", d.papers && "What documents do I have?", "What does earnest money mean?"]
        : ["What happens next?", "Find 3 bedrooms under $400K", d.papers && "What documents do I have?", "Why get pre-approved before touring?", "What are closing costs?"];
  return list.filter((x): x is string => !!x).slice(0, 4);
}

// The line over the starters on their home page.
export const spotTitle = (d: DealFacts | null) =>
  !d ? "Have a question?" : d.kind === "sell" ? "Ask about your sale" : d.closed ? "Ask about your home" : d.underContract ? "Ask about your purchase" : "Ask about your home search";
