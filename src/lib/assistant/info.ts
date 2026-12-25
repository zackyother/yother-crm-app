import type { AssistantInfo } from "@/components/assistant";
import type { supabaseServer } from "@/lib/supabase-server";
import { fill, loadSettings, practiceMode } from "./settings";
import { STARTERS, WORDS } from "./wording";

// What a screen needs to show the assistant, or null when it's off (then nothing appears at all).
export async function assistantInfo(sb: Awaited<ReturnType<typeof supabaseServer>>, o: { userId: string; page: AssistantInfo["page"]; mood?: "sell" | "buy" | "none"; client: boolean; homesOpen?: boolean }): Promise<AssistantInfo | null> {
  const s = await loadSettings(sb);
  if (!s?.enabled) return null;
  const homesOpen = o.homesOpen ?? !!(await sb.from("listings").select("listing_key", { count: "exact", head: true })).count;
  // Before listings are connected, the assistant sticks to questions about their page.
  const starters = (o.page === "homes" ? STARTERS.homes : o.page === "listing" ? STARTERS.home : STARTERS[o.mood ?? "none"]).filter((x) => homesOpen || !/^find\b/i.test(x));
  if (o.page === "homes" && !homesOpen) return null;
  const w = (k: keyof typeof WORDS) => fill(WORDS[k], s);
  return {
    who: o.userId, practice: practiceMode(), phone: s.agent_phone, agent: s.agent_first, starters: [...starters], page: o.page, canSend: o.client,
    words: {
      title: w("title"), who: w("who"), hello: homesOpen ? w("hello") : w("helloNoHomes"), placeholder: homesOpen ? w("placeholder") : "Ask a question", privacy: w("privacy"), practice: w("practice"),
      chip: w("chip"), pill: w("pill"), detail: w("detail"), detailSub: w("detailSub"), trouble: w("trouble"), sent: w("sent"),
    },
  };
}
