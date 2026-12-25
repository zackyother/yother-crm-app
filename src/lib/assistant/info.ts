import type { AssistantInfo } from "@/components/assistant";
import { sellerShowings, type SellerShowings } from "@/lib/showings";
import { isStaging } from "@/lib/staging";
import type { supabaseServer } from "@/lib/supabase-server";
import { homesLoaded } from "@/lib/mls";
import { CLOSING_STEP } from "@/lib/stages";
import { fill, loadSettings, practiceMode } from "./settings";
import { askTopic, dealStarters, type DealFacts } from "./starters";
import { STARTERS, WORDS } from "./wording";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
type PageDeal = { id: string; kind: string; status: string; stage: number; price: number | null; closing_on: string | null; is_land?: boolean | null; next_deadline_at: string | null; next_deadline_label: string | null };
type User = { id: string; user_metadata?: Record<string, unknown>; last_sign_in_at?: string };

// What the page on screen has already read about the deal, so it isn't asked for twice.
export type OnPage = { steps: { label: string; due_at: string | null; done: boolean }[]; offers: { price: number | null; status: string }[]; papers: number };
type Shown = SellerShowings | null | Promise<SellerShowings | null>;

// What's really on this deal's page, for choosing which questions to offer.
async function factsOf(sb: SB, d: PageDeal, showings?: Shown, onPage?: OnPage): Promise<DealFacts> {
  const sell = d.kind === "sell", closed = d.status === "closed", underContract = !closed && d.stage >= 3;
  const [{ steps, offers, papers }, shown] = await Promise.all([
    onPage ?? Promise.all([
      sb.from("deal_steps").select("label,due_at,done").eq("deal_id", d.id),
      sb.from("offers").select("price,status").eq("deal_id", d.id).neq("status", "declined"),
      sb.from("deal_documents").select("id", { count: "exact", head: true }).eq("deal_id", d.id).eq("visible_to_client", true).eq("status", "ready"),
    ]).then(([s, o, p]) => ({ steps: s.data, offers: o.data, papers: p.count })),
    showings !== undefined ? showings : sell && !closed ? sellerShowings(sb, d.id) : null,
  ]);
  const ahead = (at: string | null | undefined) => (at && new Date(at).getTime() > Date.now() - 864e5 ? at : null);
  const dated = (word: RegExp) => ahead((steps ?? []).find((s) => !s.done && s.due_at && word.test(s.label))?.due_at) ?? (word.test(d.next_deadline_label ?? "") ? ahead(d.next_deadline_at) : null);
  const taken = (offers ?? []).filter((o) => o.status === "approved");
  return {
    id: d.id, kind: d.kind, closed, land: !!d.is_land, underContract,
    price: sell && !closed ? (taken.length === 1 ? taken[0].price : null) : d.price,
    closing: closed ? d.closing_on : ahead(d.closing_on) ?? dated(CLOSING_STEP), inspection: dated(/inspection/i),
    offers: sell ? (offers ?? []).length : 0, papers: papers ?? 0,
    showings: shown ? { past: shown.past.length, next: shown.next.length, shared: shown.shared.length } : null,
  };
}

// What a screen needs to show the assistant, or null when it's off (then nothing appears at all).
// deal: the sale or purchase on screen, or null for a client without one.
// preview: the agent looking at a client's page (as: which client). It always looks new to them.
export async function assistantInfo(sb: SB, o: { user: User; page: AssistantInfo["page"]; client: boolean; homesOpen?: boolean; deal?: PageDeal | null; showings?: Shown; onPage?: OnPage; replay?: boolean; preview?: boolean; as?: string }): Promise<AssistantInfo | null> {
  const s = await loadSettings(sb);
  if (!s?.enabled) return null;
  const [homesOpen, facts] = await Promise.all([
    o.homesOpen ?? homesLoaded(sb).then((n) => n > 0),
    o.deal ? factsOf(sb, o.deal, o.showings, o.onPage) : null,
  ]);
  // Before listings are connected, the assistant sticks to questions about their page.
  const starters = (o.page === "homes" ? STARTERS.homes : o.page === "listing" ? STARTERS.home : facts ? dealStarters(facts) : STARTERS.none).filter((x) => homesOpen || !/^find\b/i.test(x));
  if (o.page === "homes" && !homesOpen) return null;
  const w = (k: keyof typeof WORDS) => fill(WORDS[k], s);
  // Kept on the client's own sign-in, so the note shows once for them and not once per phone.
  const replay = !!o.preview || (!!o.replay && isStaging());
  const meta = replay ? {} : o.user.user_metadata ?? {};
  const topic = askTopic(facts), used = !!meta.assistant_used;
  return {
    who: [o.user.id, o.preview && (o.as ?? facts?.id)].filter(Boolean).join(":"), visit: o.user.last_sign_in_at ?? "", practice: practiceMode(), phone: s.agent_phone, agent: s.agent_first, starters: [...starters], page: o.page, canSend: o.client, as: o.as, deal: facts?.id,
    tip: (o.page === "homes" || o.page === "deal") && !used && !meta[`assistant_tip_${o.page}`], sparkle: !used, replay,
    words: {
      title: w("title"), who: w("who"), hello: !homesOpen ? w("helloNoHomes") : o.page === "deal" ? w("helloDeal") : w("hello"), placeholder: homesOpen ? w("placeholder") : "Ask a question", privacy: w("privacy"), practice: w("practice"),
      chip: w("chip"), pill: w("pill"), detail: w("detail"), detailSub: w("detailSub"), trouble: w("trouble"), sent: w("sent"), tip: o.page === "deal" ? w("tipDeal").replace("{topic}", topic ?? "buying and selling") : w("tip"), top: topic ? `Ask about ${topic}` : "Ask a question",
    },
  };
}

// Remembers that a page's note was shown, or that they've used the assistant (then the notes and the
// sparkle are done for good).
export async function rememberAssistant(sb: SB, user: User, what: "used" | "homes" | "deal"): Promise<void> {
  const k = what === "used" ? "assistant_used" : `assistant_tip_${what}`;
  if (user.user_metadata?.[k] || user.user_metadata?.assistant_used) return;
  await sb.auth.updateUser({ data: { [k]: true } }).then(() => undefined, () => undefined);
}
