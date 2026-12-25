import type { Criteria } from "@/lib/mls";
import { describeCriteria } from "@/lib/mls";
import type { Block, Model, Msg, Usage } from "./model";
import { situationNote, systemPrompt, type Situation } from "./prompt";
import { areaTopics, steers, unknownAddresses, wrongQuotes } from "./rules";
import { fill, type AssistantSettings } from "./settings";
import { runTool, type Ctx, type Draft, type SearchShown } from "./tools";
import { WORDS } from "./wording";

// What the browser receives, one line of JSON at a time.
export type Event =
  | { t: "text"; v: string }                                    // more words of the reply
  | { t: "reset" }                                              // the words so far were a step along the way
  | { t: "doing"; v: string }                                   // "Looking at homes"
  | { t: "search"; v: SearchShown }
  | { t: "draft"; v: Draft }
  | { t: "done"; text: string; sources: { n: number; label: string; href: string }[]; notes: string[] }
  | { t: "error"; v: string };

export type ChatTurn = { role: "user" | "assistant"; text: string };
export type Result = { usage: Usage; model: string; tools: string[]; flags: string[] };

const DOING: Record<string, string> = {
  search_homes: "Looking at homes", home_details: "Looking at that home", my_page: "Checking your page", my_documents: "Checking your documents",
  read_document: "Reading that paper", look_up_answers: "Looking that up", write_to_agent: "Writing a note",
};
const STEPS = 5;                  // model calls for one message, at most
export const MAX_MESSAGE = 700;   // characters

const today = () => new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", weekday: "long", month: "long", day: "numeric", year: "numeric" });
const MARK = /\s*\[\[\s*(s\d+)\s*\]\]/g;

// Answers one message. The model only ever sees: the standing instructions, this chat, a note on
// what's on screen, and what the tools return for this client.
export async function answer(o: {
  model: Model; settings: AssistantSettings; ctx: Ctx; history: ChatTurn[]; message: string;
  situation: Omit<Situation, "today" | "topics" | "search">; signal?: AbortSignal;
}, emit: (e: Event) => void): Promise<Result> {
  const { ctx, settings } = o;
  const topics = areaTopics(o.message);
  const note = situationNote({ ...o.situation, today: today(), topics, search: hasFilters(ctx.current) ? describeCriteria(ctx.current) : null });
  const messages: Msg[] = [
    ...o.history.map((h): Msg => ({ role: h.role, content: h.text })),
    { role: "user", content: o.message },
    { role: "system", content: note } as Msg,
  ];
  ctx.known.push(note, o.message, ...o.history.map((h) => h.text));
  const system = systemPrompt(settings);
  const usage: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const flags: string[] = [];
  let model = settings.model, text = "", ended = false;

  for (let step = 0; step < STEPS && !ended; step++) {
    // Words stop appearing the moment they turn into talk about an area; the check below then
    // swaps in the standing line.
    let soFar = "";
    const say = hideMarks((v) => { soFar += v; if (!steers(soFar)) emit({ t: "text", v }); });
    const turn = await o.model({ system, messages, last: step === STEPS - 1, signal: o.signal }, say.push);
    say.end();
    model = turn.model;
    usage.input += turn.usage.input; usage.output += turn.usage.output; usage.cacheRead += turn.usage.cacheRead; usage.cacheWrite += turn.usage.cacheWrite;
    const words = turn.content.filter((b): b is Extract<Block, { type: "text" }> => b.type === "text").map((b) => b.text).join("");

    // Tools run only when the model stopped to use them; a reply cut off mid-way never runs any.
    if (turn.stop === "tool_use") {
      const calls = turn.content.filter((b): b is Extract<Block, { type: "tool_use" }> => b.type === "tool_use");
      messages.push({ role: "assistant", content: turn.content as unknown as Extract<Msg["content"], unknown[]> });
      if (words) emit({ t: "reset" });
      emit({ t: "doing", v: DOING[calls[0]?.name] ?? "Working on it" });
      const before = ctx.search, draft = ctx.draft;
      // In order, not side by side, so two searches in one step can't cross.
      const results = [];
      for (const c of calls) { const r = await runTool(c.name, c.input, ctx); results.push({ type: "tool_result" as const, tool_use_id: c.id, content: r.content, ...(r.is_error ? { is_error: true } : {}) }); }
      messages.push({ role: "user", content: results });
      if (ctx.search && ctx.search !== before) emit({ t: "search", v: ctx.search });
      if (ctx.draft && ctx.draft !== draft) emit({ t: "draft", v: ctx.draft });
      continue;
    }
    ended = true;
    if (turn.stop === "refusal") { flags.push("refused"); text = fill(WORDS.refused, settings); }
    else if (!words.trim() || (turn.stop !== "end_turn" && turn.stop !== "stop_sequence")) { flags.push("cut_off"); text = fallbackLine(ctx, settings); }
    else text = words.trim();
  }
  if (!ended) { flags.push("too_many_steps"); text = fallbackLine(ctx, settings); }

  // Last look before it counts as the answer. These don't rely on the model.
  const notes: string[] = [];
  if (steers(text)) { flags.push("area"); text = ctx.search ? `I set your search to ${ctx.search.label}.` : ""; if (!topics.length) notes.push(fill(settings.area_note, settings)); }
  if (topics.length) notes.push(fill(settings.area_note, settings));
  const strange = unknownAddresses(text, ctx.known.join(" "));
  if (strange.length) { flags.push("address"); text = fill(WORDS.notSure, settings); }
  if (ctx.papers.length) {
    if (wrongQuotes(text, ctx.papers.join("\n")).length) { flags.push("quote"); notes.push(WORDS.checkQuote); }
    notes.push(WORDS.legal);
  }

  // Markers like [[s1]] become numbered links; anything that doesn't match a real source is dropped.
  const order: string[] = [];
  text = text.replace(MARK, (_, id: string) => {
    if (!ctx.sources.some((s) => s.id === id)) return "";
    if (!order.includes(id)) order.push(id);
    return ` [${order.indexOf(id) + 1}]`;
  }).replace(/\[\[[^\]]*\]\]/g, "").trim();
  const sources = order.map((id, i) => { const s = ctx.sources.find((x) => x.id === id)!; return { n: i + 1, label: s.label, href: s.href }; });
  emit({ t: "done", text, sources, notes });
  return { usage, model, tools: [...new Set(ctx.used)], flags };
}

const hasFilters = (c: Criteria) => Object.values({ ...c, hide: undefined, keys: undefined }).some((v) => v !== undefined);

function fallbackLine(ctx: Ctx, s: AssistantSettings): string {
  if (ctx.search) return ctx.search.total ? `I set your search to ${ctx.search.label}. ${ctx.search.total} ${ctx.search.total === 1 ? "home matches" : "homes match"}.` : `Nothing matches ${ctx.search.label} right now.`;
  return fill(WORDS.trouble, s);
}

// Holds back "[[s1]]" while the words stream in, so a client never sees a half-written marker.
function hideMarks(out: (t: string) => void) {
  let held = "";
  return {
    push(t: string) {
      held = (held + t).replace(MARK, "").replace(/\[\[[^\]]*\]\]/g, "");
      const cut = held.search(/\s*\[(?:\[[^\]]*\]?)?$/);
      const ready = cut < 0 ? held : held.slice(0, cut);
      if (ready) out(ready);
      held = cut < 0 ? "" : held.slice(cut);
    },
    end() { if (held && !held.trimStart().startsWith("[[")) out(held); held = ""; },
  };
}
