import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getMlsSettings } from "@/lib/mls";
import { isStaging } from "@/lib/staging";

// Who the page assistant works for, how it sounds and what it's allowed to do. Everything an agent
// or brokerage would change is a setting (assistant_settings and mls_settings), never written into
// the code or the prompt, so the same assistant can serve another agent by changing two rows.
export type AssistantSettings = {
  enabled: boolean;
  agent_name: string;          // from mls_settings, already used on every listing screen
  agent_first: string;
  agent_phone: string;
  brokerage_name: string;
  mls_name: string;
  market: string;
  tone: string;
  hand_off: string;            // what it says when a question belongs to the agent
  area_note: string;           // the one answer everyone gets about schools, safety and neighbors
  model: string;
  effort: "low" | "medium" | "high";
  per_client_daily: number;
  monthly_messages: number;
  monthly_cost_usd: number;
  read_documents: boolean;     // may the wording of a client's papers go to the AI service?
  share_listings: boolean;     // may details of MLS listings go to the AI service?
};

export const DEFAULTS: AssistantSettings = {
  enabled: false,
  agent_name: "Zack Yother", agent_first: "Zack", agent_phone: "256-783-5077", brokerage_name: "Capstone Realty", mls_name: "ValleyMLS",
  market: "Huntsville and Madison County, Alabama",
  tone: "Friendly, plain and brief, like a helpful person at the front desk. Short sentences and everyday words. Never pushy.",
  hand_off: "That's a question for {agent}. Here's a note you can send, and you can change it first.",
  area_note: "I search by the home itself. I don't rate neighborhoods or say who lives in them, and that's the same for everyone. For schools, see the Alabama State Department of Education's report cards. For safety, ask the local police department, and visit at different times of day.",
  model: "claude-opus-5-6", effort: "low",
  per_client_daily: 40, monthly_messages: 2000, monthly_cost_usd: 25,
  read_documents: false, share_listings: false,
};

// The assistant shows only where it can work: the test site (with practice replies until a key is
// added there), or a site with its own key. On top of that, `enabled` is the agent's on/off switch.
export const hasKey = () => !!process.env.ANTHROPIC_API_KEY;
export const practiceMode = () => !hasKey() && isStaging();

export const canWork = () => hasKey() || practiceMode();

export const loadSettings = cache(async (db: SupabaseClient): Promise<AssistantSettings | null> => {
  if (!canWork()) return null;
  const [{ data: a, error }, { agent_name, agent_phone, brokerage_name, mls_name }] = await Promise.all([
    db.from("assistant_settings").select("*").eq("id", 1).maybeSingle(),
    getMlsSettings(db),
  ]);
  if (error || !a) return null;                      // table not set up on this site yet
  const clean = (o: Record<string, unknown> | null) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v != null && v !== ""));
  const s = { ...DEFAULTS, ...clean({ agent_name, agent_phone, brokerage_name, mls_name }), ...clean(a) } as AssistantSettings;
  s.monthly_cost_usd = Number(s.monthly_cost_usd);
  if (!a.agent_first) s.agent_first = s.agent_name.split(/\s+/)[0];
  return s;
});

// Fills {agent}, {agent_name}, {phone}, {brokerage}, {market} and {mls} into a line of wording.
export function fill(line: string, s: AssistantSettings): string {
  return line.replace(/\{(agent|agent_name|phone|brokerage|market|mls)\}/g, (_, k: string) =>
    ({ agent: s.agent_first, agent_name: s.agent_name, phone: s.agent_phone, brokerage: s.brokerage_name, market: s.market, mls: s.mls_name })[k]!);
}
