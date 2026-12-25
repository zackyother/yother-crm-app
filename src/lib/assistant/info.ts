import type { AssistantInfo } from "@/components/assistant";
import { sellerShowings, type SellerShowings } from "@/lib/showings";
import { isStaging } from "@/lib/staging";
import type { supabaseServer } from "@/lib/supabase-server";
import { fill, loadSettings, practiceMode } from "./settings";
import { dealStarters, spotTitle, type DealFacts } from "./starters";
import { STARTERS, WORDS } from "./wording";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
type PageDeal = { id: string; kind: string; status: string; stage: number; price: number | null; closing_on: string | null; next_deadline_at: string | null; next_deadline_label: string | null };
type User = { id: string; user_metadata?: Record<string, unknown> };

// What's really on this deal's page, for choosing which questions to offer.
async function factsOf(sb: SB, d: PageDeal, showings?: SellerShowings | null): Promise<DealFacts> {
  const sell = d.kind === "sell", closed = d.status === "closed", underContract = !closed && d.stage >= 3;
  const [{ data: steps }, { data: offers }, { count: papers }, shown] = await Promise.all([
    sb.from("deal_steps").select("label,due_at,done").eq("deal_id", d.id),
    sb.from("offers").select("price,status").eq("deal_id", d.id).neq("status", "declined"),
    sb.from("deal_documents").select("id", { count: "exact", head: true }).eq("deal_id", d.id).eq("visible_to_client", true).eq("status", "ready"),
    showings !== undefined ? showings : sell && !closed ? sellerShowings(sb, d.id) : null,
  ]);
  const ahead = (at: string | null | undefined) => (at && new Date(at).getTime() > Date.now() - 864e5 ? at : null);
  const dated = (word: RegExp) => ahead((steps ?? []).find((s) => !s.done && s.due_at && word.test(s.label))?.due_at) ?? (word.test(d.next_deadline_label ?? "") ? ahead(d.next_deadline_at) : null);
  const taken = (offers ?? []).filter((o) => o.status === "approved");
  return {
    id: d.id, kind: d.kind, closed, underContract,
    price: sell && !closed ? (taken.length === 1 ? taken[0].price : null) : d.price,
    closing: closed ? d.closing_on : ahead(d.closing_on) ?? dated(/closing/i), inspection: dated(/inspection/i),
    offers: sell ? (offers ?? []).length : 0, papers: papers ?? 0,
    showings: shown ? { past: shown.past.length, next: shown.next.length, shared: shown.shared.length } : null,
  };
}

// What a screen needs to show the assistant, or null when it's off (then nothing appears at all).
// deal: the sale or purchase on screen, or null for a client without one.
export async function assistantInfo(sb: SB, o: { user: User; page: AssistantInfo["page"]; client: boolean; homesOpen?: boolean; deal?: PageDeal | null; showings?: SellerShowings | null; replay?: boolean }): Promise<AssistantInfo | null> {
  const s = await loadSettings(sb);
  if (!s?.enabled) return null;
  const [homesOpen, facts] = await Promise.all([
    o.homesOpen ?? sb.from("listings").select("listing_key", { count: "exact", head: true }).then((r) => !!r.count),
    o.deal ? factsOf(sb, o.deal, o.showings) : null,
  ]);
  // Before listings are connected, the assistant sticks to questions about their page.
  const starters = (o.page === "homes" ? STARTERS.homes : o.page === "listing" ? STARTERS.home : facts ? dealStarters(facts) : STARTERS.none).filter((x) => homesOpen || !/^find\b/i.test(x));
  if (o.page === "homes" && !homesOpen) return null;
  const w = (k: keyof typeof WORDS) => fill(WORDS[k], s);
  // Kept on the client's own sign-in, so the note shows once for them and not once per phone.
  const replay = !!o.replay && isStaging();
  const known = replay ? "" : String(o.user.user_metadata?.assistant ?? "");
  return {
    who: o.user.id, practice: practiceMode(), phone: s.agent_phone, agent: s.agent_first, starters: [...starters], page: o.page, canSend: o.client, deal: facts?.id,
    tip: o.page === "homes" && !known, sparkle: known !== "used", replay,
    words: {
      title: w("title"), who: w("who"), hello: homesOpen ? w("hello") : w("helloNoHomes"), placeholder: homesOpen ? w("placeholder") : "Ask a question", privacy: w("privacy"), practice: w("practice"),
      chip: w("chip"), pill: w("pill"), detail: w("detail"), detailSub: w("detailSub"), trouble: w("trouble"), sent: w("sent"), tip: w("tip"), spot: spotTitle(facts), spotSub: w("spotSub"), spotAsk: w("spotAsk"),
    },
  };
}

// Remembers that the note was shown, or that they've used the assistant (then the sparkle stops too).
export async function rememberAssistant(sb: SB, user: User, what: "shown" | "used"): Promise<void> {
  const now = user.user_metadata?.assistant;
  if (now === "used" || now === what) return;
  await sb.auth.updateUser({ data: { assistant: what } }).then(() => undefined, () => undefined);
}
