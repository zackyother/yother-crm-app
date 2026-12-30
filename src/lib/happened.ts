// "Everything that's happened": one deal's story, newest first, put together from what the client can
// already see elsewhere on their page. Plain functions and words, so they can be checked without a
// database. Something with no known day is left out rather than given one. {agent} comes from settings.

const TZ = "America/Chicago";   // the same as src/lib/time.ts, repeated so this file checks on its own

export type Kind = "news" | "show" | "offer" | "doc" | "step" | "you";
export type Entry = { kind: Kind; at: string; timed: boolean; text: string; quote?: string; goes?: "docs" | "offers" | "showings" | "tours" };

export const HAPPENED = {
  title: "Everything that's happened",
  subSell: "Every update, showing, offer and paper, newest first",
  subBuy: "Every update, tour, offer and paper, newest first",
  subClosed: "The whole story of your {side}, newest first",
  all: "All",
  empty: "Nothing here yet",
  emptySub: "{agent}'s updates, your papers and each finished step show up here as they happen.",
  older: "Show {n} older",
  foot: "Something missing or not right? Text {agent}.",
  footBody: "Hi {agent}, a question about my timeline: ",
  // One entry each
  doc: "New in your documents: {what}",
  more: "{list} and {n} more",
  step: "Checked off: {what}",
  showing: "Showing at your home",
  tour: "Tour of {home}",
  offerIn: "{agent} added an offer of {price}",
  offerInPlain: "{agent} added an offer",
  offerYes: "You accepted the offer of {price}",
  offerYesPlain: "You accepted an offer",
  mineIn: "{agent} added your offer of {price} on {home}",
  mineYes: "The seller accepted your offer of {price} on {home}",
  aHome: "a home",
  sellForm: "Your property questionnaire went to {agent}",
  buyForm: "Your home wish list went to {agent}",
  soldIt: "Your sale closed",
  boughtIt: "Your purchase closed",
} as const;

// The label on each entry and on the buttons at the top.
export const KIND_WORDS: Record<Kind, { tag: string; many: string }> = {
  news: { tag: "From {agent}", many: "From {agent}" },
  show: { tag: "Showing", many: "Showings" },
  offer: { tag: "Offer", many: "Offers" },
  doc: { tag: "Document", many: "Documents" },
  step: { tag: "Step", many: "Steps" },
  you: { tag: "From you", many: "From you" },
};
export const KINDS = Object.keys(KIND_WORDS) as Kind[];
// A buyer goes on tours. A seller has showings.
export const kindWord = (k: Kind, form: "tag" | "many", selling: boolean) => (k === "show" && !selling ? (form === "tag" ? "Tour" : "Tours") : KIND_WORDS[k][form]);

const fill = (line: string, more: Record<string, string>) => line.replace(/\{(\w+)\}/g, (all, k: string) => more[k] ?? all);
const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
export const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
// A day with no time ("2026-12-22"), kept at noon so it stays that day in Huntsville.
const noon = (ymd: string) => `${ymd.slice(0, 10)}T18:00:00.000Z`;

export type Rows = {
  selling: boolean; closed: boolean; closedOn: string | null;
  updates: { body: string; posted_at: string | null }[];
  docs: { label: string; uploaded_at: string }[];
  steps: { label: string; done: boolean; done_at: string | null; checked_at?: string | null }[];
  offers: { price: number | null; status: string; accepted_on: string | null; added_at?: string | null; home: string | null }[];
  showings: { at: string; comment: string | null }[];
  tours: { at: string | null; home: string }[];
  form: { kind: "sell" | "buy"; sentAt: string | null } | null;
};

export function historyOf(r: Rows, agent: string, now = Date.now()): Entry[] {
  const out: Entry[] = [];
  // Nothing dated ahead is something that has happened. A day counts once it's here.
  const today = dayKey(new Date(now).toISOString());
  const add = (e: Omit<Entry, "timed">, date: string | null | undefined, dayOnly = false) => {
    if (!date) return;
    const at = dayOnly ? noon(date) : new Date(date).toISOString();
    if (dayOnly ? dayKey(at) <= today : Date.parse(at) <= now) out.push({ ...e, at, timed: !dayOnly });
  };
  const S = (line: string, more: Record<string, string> = {}) => fill(line, { agent, ...more });

  for (const u of r.updates) if (u.body.trim()) add({ kind: "news", at: "", text: u.body.trim() }, u.posted_at);

  // Papers often arrive a handful at a time. One day's worth is one entry.
  const byDay = new Map<string, Rows["docs"]>();
  for (const d of [...r.docs].sort((a, b) => Date.parse(b.uploaded_at) - Date.parse(a.uploaded_at))) byDay.set(dayKey(d.uploaded_at), [...(byDay.get(dayKey(d.uploaded_at)) ?? []), d]);
  for (const list of byDay.values()) {
    const names = [...new Set(list.map((d) => d.label.trim()))], first = names.slice(0, 3).join(", ");
    const what = names.length > 3 ? fill(HAPPENED.more, { list: first, n: String(names.length - 3) }) : first;
    add({ kind: "doc", at: "", text: S(HAPPENED.doc, { what }), goes: "docs" }, list[0].uploaded_at);
  }

  for (const s of r.steps) if (s.done) add({ kind: "step", at: "", text: S(HAPPENED.step, { what: s.label }) }, s.done_at ?? s.checked_at);

  for (const o of r.offers) {
    const price = o.price == null ? null : money(Number(o.price)), home = o.home ?? HAPPENED.aHome;
    // With no price in, the words around it still have to read right.
    const line = (withPrice: string) => S(price ? withPrice : withPrice.replace(" of {price}", ""), { price: price ?? "", home });
    const goes = r.closed ? undefined : "offers" as const;
    add({ kind: "offer", at: "", text: r.selling ? S(price ? HAPPENED.offerIn : HAPPENED.offerInPlain, { price: price ?? "" }) : line(HAPPENED.mineIn), goes }, o.added_at);
    if (o.status === "approved") add({ kind: "offer", at: "", text: r.selling ? S(price ? HAPPENED.offerYes : HAPPENED.offerYesPlain, { price: price ?? "" }) : line(HAPPENED.mineYes), goes }, o.accepted_on, true);
  }

  for (const s of r.showings) add({ kind: "show", at: "", text: HAPPENED.showing, ...(s.comment?.trim() ? { quote: s.comment.trim() } : {}), goes: r.closed ? undefined : "showings" }, s.at);
  for (const t of r.tours) add({ kind: "show", at: "", text: S(HAPPENED.tour, { home: t.home }), goes: "tours" }, t.at);
  if (r.form) add({ kind: "you", at: "", text: S(r.form.kind === "sell" ? HAPPENED.sellForm : HAPPENED.buyForm) }, r.form.sentAt);
  if (r.closed) add({ kind: "step", at: "", text: r.selling ? HAPPENED.soldIt : HAPPENED.boughtIt }, r.closedOn, true);

  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

// Entries under the day they belong to, in the order they come in.
export function byDay(entries: Entry[]): { day: string; at: string; items: Entry[] }[] {
  const days: { day: string; at: string; items: Entry[] }[] = [];
  for (const e of entries) {
    const day = dayKey(e.at), last = days[days.length - 1];
    if (last?.day === day) last.items.push(e); else days.push({ day, at: e.at, items: [e] });
  }
  return days;
}
