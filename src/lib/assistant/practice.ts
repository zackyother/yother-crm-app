import { ALL_ANSWERS, plain } from "@/lib/answers";
import { FEATURES } from "@/lib/mls";
import type { Block, Model, Msg } from "./model";

// PRACTICE REPLIES: a stand-in for the AI, used only on the test site while no key is set up, so the
// screens, the search and the safety checks can be tried end to end. It matches words with simple
// rules, says so on screen, and is nowhere near as able as the real thing.

const PLACES = ["Owens Cross Roads", "Hampton Cove", "Meridianville", "Hazel Green", "New Market", "Huntsville", "Madison", "Harvest", "Athens", "Decatur", "Gurley", "Blossomwood", "Five Points", "Twickenham", "Monte Sano", "Jones Valley", "Bailey Cove", "Hays Farm", "Clift Farm", "Town Madison", "Lake Forest", "Village of Providence", "Merrimack"];
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const FEATURE_WORDS: [string, RegExp][] = [
  ["garage", /garage/], ["fence", /fence/], ["porch", /porch|patio|deck/], ["pool", /\bpool/], ["onelevel", /one[- ](?:level|story)|single[- ](?:level|story)|no stairs/], ["mainbed", /(?:primary|master)[^.]*(?:main|downstairs|first floor)/],
  ["office", /office/], ["bonus", /bonus/], ["basement", /basement/], ["workshop", /workshop/], ["fireplace", /fireplace/], ["hardwood", /hardwood/], ["newbuild", /new (?:construction|build)/], ["culdesac", /cul[- ]de[- ]sac/], ["wooded", /wooded|trees/], ["water", /lake|waterfront/], ["stepfree", /wheelchair|step[- ]free|accessible/],
];
const num = (s?: string) => (s ? WORDS[s] ?? Number(s) : undefined);
const cash = (a: string, unit?: string) => { const v = Number(a.replace(/,/g, "")); return unit?.startsWith("m") ? v * 1e6 : unit || v < 5000 ? v * 1000 : v; };

export function readSearch(m: string): Record<string, unknown> | null {
  const t = m.toLowerCase();
  const o: Record<string, unknown> = {};
  const beds = t.match(/\b(\d|one|two|three|four|five|six)\s*(?:\+|or more|plus)?[- ]*(?:bed|br\b|bd\b)/); if (beds) o.beds = num(beds[1]);
  const baths = t.match(/\b(\d|one|two|three|four)\s*(?:\+|or more)?[- ]*(?:bath|ba\b)/); if (baths) o.baths = num(baths[1]);
  const pair = t.match(/\b(\d)\s*\/\s*(\d)\b/); if (pair) { o.beds = Number(pair[1]); o.baths = Number(pair[2]); }
  const max = t.match(/(?:under|below|less than|up to|max(?:imum)?(?: of)?|at most|no more than|to|<)\s*\$?([\d,.]+)\s*(k|m|thousand|million)?/); if (max && cash(max[1], max[2]) >= 50000) o.max_price = cash(max[1], max[2]);
  const min = t.match(/(?:over|above|more than|at least|from|starting at|between)\s*\$?([\d,.]+)\s*(k|m|thousand|million)?(?!\s*(?:bed|bath|sq|acre|br|ba))/); if (min && cash(min[1], min[2]) >= 50000) o.min_price = cash(min[1], min[2]);
  const sq = t.match(/([\d,]{3,6})\s*\+?\s*(?:sq|square)/); if (sq) o.min_sqft = Number(sq[1].replace(/,/g, ""));
  const lot = t.match(/([\d.]+)\s*\+?\s*acres?/); if (lot) o.min_lot_acres = Number(lot[1]);
  const areas = PLACES.filter((p) => new RegExp(`\\b${p.toLowerCase()}\\b`).test(t)); const zip = t.match(/\b35\d{3}\b/); if (areas.length || zip) o.area = [...areas, ...(zip ? [zip[0]] : [])].join(" or ");
  const types = [[/town ?(?:house|home)/, "townhouse"], [/condo/, "condo"], [/\bland\b|\blots?\b(?! size)/, "land"], [/\bhouses?\b/, "house"]].filter(([r]) => (r as RegExp).test(t)).map(([, k]) => k); if (types.length) o.types = types;
  const feats = FEATURE_WORDS.filter(([k, r]) => r.test(t) && FEATURES.some((f) => f.key === k)).map(([k]) => k); if (feats.length) o.features = feats;
  if (/this week|new listings?|just listed|what'?s new/.test(t)) o.listed_within_days = 7;
  if (/open house/.test(t)) o.open_houses_only = true;
  if (/price (?:cut|drop)|reduced/.test(t)) o.price_cuts_only = true;
  if (/cheapest|lowest price/.test(t)) o.sort = "price_low";
  return Object.keys(o).length ? o : null;
}

const lastText = (messages: Msg[]) => { const u = messages.filter((m) => m.role === "user" && typeof m.content === "string"); return String(u[u.length - 1]?.content ?? ""); };
const noteOf = (messages: Msg[]) => messages.filter((m) => (m.role as string) === "system").map((m) => String(m.content)).join("\n");
const results = (messages: Msg[]) => messages.flatMap((m) => (m.role === "user" && Array.isArray(m.content) ? m.content.filter((b) => b.type === "tool_result").map((b) => { try { return JSON.parse(String((b as { content?: unknown }).content)); } catch { return {}; } }) : []));
let k = 0;
const call = (name: string, input: unknown): Block => ({ type: "tool_use", id: `practice_${++k}`, name, input } as Block);

const ABOUT_SHOWINGS = /\bshowings\b|next showing|(?:buyers?|people|anyone|they) (?:say|said|think)|feedback/;

function decide(q: string, note: string, done: Record<string, never>[]): Block | string {
  const t = q.toLowerCase();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = (done[done.length - 1] ?? null) as any;
  if (!r) {
    if (/\b(?:should i|good (?:deal|price|offer)|worth it|too (?:much|low|high)|back out|cancel|legal(?:ly)?|lawyer|sue|obligated|have to|am i allowed|commission|your fee|negotiat|what (?:is|'s) (?:my|this|the) (?:home|house) worth|counter)\b/.test(t)) return call("write_to_agent", { kind: "question", message: q });
    if (ABOUT_SHOWINGS.test(t) || /\b(?:my|the) (?:sale|purchase|list|accepted) price|my (?:home|house) sell for|(?:offers|when did i close)\b/.test(t) && !/compare|several|what's a/.test(t)) return call("my_page", {});
    if (/\b(?:tour|see it|showing|visit)\b/.test(t) && /\b(?:this|it|home|house|tour)\b/.test(t)) return call("write_to_agent", { kind: "tour", message: q, home_id: note.match(/looking at this home:.*\(id ([^)]+)\)/)?.[1] ?? "" });
    if (/\b(?:document|documents|paper|papers|contract|report|appraisal|statement|disclosure|files)\b/.test(t)) return call("my_documents", {});
    if (/\b(?:next|closing (?:date|day)|when|deadline|step|checklist|update|my (?:sale|purchase|offer|offers|page|inspection)|do i have)\b/.test(t) && !/what does|what is|what are/.test(t)) return call("my_page", {});
    if (/(?:this|that|first|second) (?:home|house|one)|does it have|tell me (?:more )?about/.test(t)) { const id = note.match(/looking at this home:.*?\(id ([^)]+)\)/)?.[1] ?? note.match(/1\. [^;]*?\(id ([^)]+)\)/)?.[1]; if (id) return call("home_details", { id }); }
    const terms = t.replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !["what", "does", "mean", "with", "this", "that", "have", "home", "homes", "find", "about"].includes(w));
    const search = readSearch(q);
    if (search && !/what does|what is|what are/.test(t)) return call("search_homes", search);
    const best = ALL_ANSWERS.map((a) => ({ id: a.id, s: terms.reduce((n, w) => n + (a.q.toLowerCase().includes(w) ? 3 : plain(a).includes(w) ? 1 : 0), 0) })).sort((a, b) => b.s - a.s)[0];
    if (best?.s >= 3) return call("look_up_answers", { ids: [best.id] });
    return "I can search homes by price, size, features or a town you name, or check your page for dates and papers. What would you like?";
  }
  if (r.shown_to_client) return "That's a question for Zack. Here's a note you can send, and you can change it first.";
  if (r.search_now_set_to) return r.total ? `I found ${r.total} ${r.total === 1 ? "home" : "homes"}: ${r.search_now_set_to}. Want me to narrow it down?` : `Nothing matches ${r.search_now_set_to} right now.${r.if_loosened?.[0] ? ` With ${r.if_loosened[0].change}, there ${r.if_loosened[0].homes === 1 ? "is 1 home" : `are ${r.if_loosened[0].homes} homes`}. Want me to try that?` : ""}`;
  if (r.not_open || r.unknown_place) return r.not_open ?? `I don't see homes listed under "${r.unknown_place}". Is there another town, neighborhood or ZIP to try?`;
  if (r.papers) {
    if (!r.papers.length) return `There aren't any papers on your page yet. [[${r.source}]]`;
    const want = t.match(/contract|inspection|appraisal|closing|statement|disclosure|survey/)?.[0];
    const p = want && r.papers.find((x: { name: string }) => x.name.toLowerCase().includes(want));
    if (p && /say|what|when|how|does|much|read/.test(t) && !/what (?:documents|papers|files)/.test(t)) return call("read_document", { id: p.id });
    return `You have ${r.papers.length} ${r.papers.length === 1 ? "paper" : "papers"}:\n${r.papers.slice(0, 8).map((x: { name: string; home: string }) => `- ${x.name}${x.home ? ` (${x.home})` : ""}`).join("\n")}\n[[${r.source}]]`;
  }
  if (r.not_read) return `I can't read inside ${r.name}, but you can open it here. [[${r.source}]]`;
  if (r.text_information_only) {
    const terms = t.replace(/[^a-z ]/g, " ").split(/\s+/).filter((w) => w.length > 3);
    const lines = r.text_information_only.flatMap((p: { page: number; text: string }) => p.text.split(/(?<=[.;])\s+|\n/).map((x) => ({ page: p.page, x: x.trim() }))).filter((l: { x: string }) => l.x.length > 15);
    const best = lines.map((l: { x: string }) => ({ ...l, s: terms.filter((w) => l.x.toLowerCase().includes(w)).length })).sort((a: { s: number }, b: { s: number }) => b.s - a.s)[0];
    return best ? `${r.name}, page ${best.page}, says "${best.x.slice(0, 220)}" [[${r.source}]]` : `I didn't find that in ${r.name}. [[${r.source}]]`;
  }
  if (r.deals) {
    const d = r.deals.find((x: { on_screen_now?: boolean }) => x.on_screen_now) ?? r.deals.find((x: { status: string }) => x.status === "active") ?? r.deals[0];
    if (!d) return "There's no sale or purchase on your page yet.";
    const home = d.what.replace(/^.* of /, ""), s = d.showings;
    if (ABOUT_SHOWINGS.test(t)) {
      if (!s) return `There are no showings on your page for ${home}. [[${d.source}]]`;
      const f = s.buyer_feedback_on_the_page;
      if (/say|said|think|feedback/.test(t)) return typeof f === "string" ? `There's no buyer feedback on your page right now. Want to ask Zack about it? [[${s.source}]]` : `Here's the buyer feedback on your page${f.on_price ? `. On price, ${f.on_price}` : ""}:\n${f.comments_information_only.map((c: { shown_on: string; comment: string }) => `- ${c.shown_on}: "${c.comment}"`).join("\n")}\n[[${s.source}]]`;
      if (/next|coming|upcoming/.test(t)) return s.coming_up[0] ? `The next showing is ${s.coming_up[0]}. [[${s.source}]]` : `No showings are coming up on your page right now. [[${s.source}]]`;
      return `${home} has had ${s.so_far} ${s.so_far === 1 ? "showing" : "showings"}${s.since ? ` since ${s.since}` : ""}.${s.coming_up[0] ? ` The next one is ${s.coming_up[0]}.` : ""} [[${s.source}]]`;
    }
    if (/price|sell for/.test(t)) {
      const [say, v] = d.purchase_price ? ["Your purchase price is", d.purchase_price] : d.accepted_offer_price ? ["The offer you accepted is", d.accepted_offer_price] : d.sold_for ? ["Your home sold for", d.sold_for] : d.list_price ? ["Your list price is", d.list_price] : ["", ""];
      return v ? `For ${home}, ${say[0].toLowerCase()}${say.slice(1)} ${v}. [[${d.source}]]` : `There's no price on your page yet for ${home}. [[${d.source}]]`;
    }
    if (/inspection/.test(t)) { const x = d.checklist.find((c: { step: string }) => /inspection/i.test(c.step)); return x?.date && x.date !== "not set yet" ? `The inspection for ${home} is ${x.date}. [[${d.source}]]` : `There's no inspection date on your page yet for ${home}. Want to ask Zack? [[${d.source}]]`; }
    if (/offers/.test(t)) return d.offers ? `You have ${d.offers.list.length} ${d.offers.list.length === 1 ? "offer" : "offers"} on your page:\n${d.offers.list.map((o: { offer: string; price: string; financing: string }) => `- ${[o.offer, o.price, o.financing].filter(Boolean).join(", ")}`).join("\n")}\n[[${d.offers.source}]]` : `There are no offers on your page yet. [[${d.source}]]`;
    if (/clos/.test(t)) return d.closing && d.status === "closed" ? `You closed on ${home} ${d.closing}. [[${d.source}]]` : d.closing ? `Closing on ${d.what.replace(/^.* of /, "")} is ${d.closing}. [[${d.source}]]` : `There's no closing date on your page yet for ${d.what.replace(/^.* of /, "")}. Want to ask Zack? [[${d.source}]]`;
    if (d.status === "closed") return `${d.what} is closed, so there are no steps left. [[${d.source}]]`;
    const next = d.checklist.find((c: { done: boolean }) => !c.done);
    return `${d.what} is on ${d.current_step}. ${next ? `Next is ${next.step}${next.date && next.date !== "not set yet" ? `, ${next.date}` : ", with no date set yet"}.` : ""} [[${d.source}]]`;
  }
  if (r.answers) return `${r.answers[0].answer.split("\n").slice(0, 2).join(" ")} [[${r.answers[0].source}]]`;
  if (r.address) return `${r.address} is ${r.price}, with ${r.beds} bedrooms, ${r.baths} baths and ${Number(r.sqft).toLocaleString("en-US")} sq ft. ${r.listing_description_information_only?.split(/(?<=\.)\s/).slice(0, 2).join(" ") ?? ""} [[${r.source}]]`;
  return "I couldn't look that up just now. You can text Zack instead.";
}

export const practice: Model = async ({ messages, last }, onText) => {
  const out = decide(lastText(messages), noteOf(messages), results(messages) as never);
  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  if (typeof out !== "string" && !last) return { content: [out], stop: "tool_use", usage, model: "practice" };
  const text = typeof out === "string" ? out : "Let me stop there.";
  for (const w of text.match(/\S+\s*/g) ?? []) { onText(w); await new Promise((r) => setTimeout(r, 12)); }
  return { content: [{ type: "text", text, citations: null } as Block], stop: "end_turn", usage, model: "practice" };
};
