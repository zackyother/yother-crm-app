import Anthropic from "@anthropic-ai/sdk";
import type { AssistantSettings } from "./settings";
import { TOOLS } from "./tools";

export type Block = Anthropic.Beta.BetaContentBlock;
export type Msg = Anthropic.Beta.BetaMessageParam;
export type Usage = { input: number; output: number; cacheRead: number; cacheWrite: number };
export type Turn = { content: Block[]; stop: string | null; usage: Usage; model: string };
// One call to whoever answers: Claude, or the practice stand-in on the test site.
export type Model = (req: { system: string; messages: Msg[]; last: boolean; signal?: AbortSignal }, onText: (t: string) => void) => Promise<Turn>;

// US dollars per million tokens (platform.claude.com pricing page, checked Dec 24, 2026). Only used
// to show an estimate and to stop at the monthly limit; the real bill is in the Claude Console.
const PRICES: Record<string, { in: number; out: number; read: number; write: number }> = {
  "claude-opus-5-6": { in: 4, out: 20, read: 0.2, write: 5 },
  "claude-sonnet-5-6": { in: 2, out: 10, read: 0.1, write: 2.5 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, read: 0.01, write: 0.125 },
};
export const MODELS = [
  { id: "claude-opus-5-6", label: "Claude Opus 5.6" }, { id: "claude-sonnet-5-6", label: "Claude Sonnet 5.6" }, { id: "claude-haiku-5-5", label: "Claude Haiku 5.5" },
];
export function costOf(model: string, u: Usage): number {
  if (model === "practice") return 0;
  const p = PRICES[model] ?? PRICES["claude-opus-5-6"];
  return (u.input * p.in + u.output * p.out + u.cacheRead * p.read + u.cacheWrite * p.write) / 1e6;
}

// Claude, through Anthropic's own library. The key comes from the server's settings
// (ANTHROPIC_API_KEY) and never reaches a browser. The instructions and tools are the same for
// every client, so they're cached and cost a fraction after the first message.
export function claude(s: AssistantSettings): Model {
  const client = new Anthropic({ timeout: 45_000, maxRetries: 1 });
  // A declined request is tried once on the model Anthropic picks. Haiku has no such fallback.
  const fallback = s.model.startsWith("claude-haiku") ? {} : { fallbacks: "default" as const, betas: ["server-side-fallback-2026-07-01" as const] };
  return async ({ system, messages, last, signal }, onText) => {
    const stream = client.beta.messages.stream({
      model: s.model,
      max_tokens: 3000,                       // room for thinking plus a short reply
      output_config: { effort: s.effort },
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      tools: TOOLS,
      tool_choice: last ? { type: "none" } : { type: "auto" },
      messages,
      ...fallback,
    }, { signal });
    stream.on("text", onText);
    const m = await stream.finalMessage();
    return {
      content: m.content, stop: m.stop_reason, model: m.model,
      usage: { input: m.usage.input_tokens, output: m.usage.output_tokens, cacheRead: m.usage.cache_read_input_tokens ?? 0, cacheWrite: m.usage.cache_creation_input_tokens ?? 0 },
    };
  };
}
