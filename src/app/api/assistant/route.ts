import { NextResponse } from "next/server";
import { criteriaFrom, LISTING_CARD_COLUMNS, shownAddress, type ListingCard } from "@/lib/mls";
import { claude, costOf } from "@/lib/assistant/model";
import { practice } from "@/lib/assistant/practice";
import { answer, MAX_MESSAGE, type ChatTurn, type Event } from "@/lib/assistant/run";
import { rememberAssistant } from "@/lib/assistant/info";
import { fill, loadSettings, practiceMode } from "@/lib/assistant/settings";
import type { Ctx } from "@/lib/assistant/tools";
import { WORDS } from "@/lib/assistant/wording";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase-server";

export const maxDuration = 60;

const PAGES: Record<string, string> = { homes: "the Homes search screen", listing: "one home's page", deal: "their dashboard", answers: "the questions and answers screen" };

// One message to the page assistant. The answer comes back a line at a time as it's written.
// Nothing said here is saved: assistant_usage keeps counts and cost, never the words.
export async function POST(req: Request) {
  // Only our own pages may call this with a client's sign-in.
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const settings = await loadSettings(sb);
  if (!settings?.enabled) return NextResponse.json({ error: "The assistant is off." }, { status: 404 });

  const body = (await req.json().catch(() => null)) as { message?: unknown; history?: unknown; query?: unknown; shown?: unknown; page?: unknown; home?: unknown; deal?: unknown; as?: unknown; total?: unknown } | null;
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message) return NextResponse.json({ error: "Type a message first." }, { status: 400 });
  if (message.length > MAX_MESSAGE) return NextResponse.json({ error: WORDS.tooLong }, { status: 400 });

  // The limits live in the database, so they hold across every device and every server.
  const { data: gate, error: gateError } = await sb.rpc("assistant_begin");
  const g = gate as { ok: boolean; id?: string; why?: string } | null;
  if (gateError || !g?.ok) {
    const line = g?.why === "minute" ? WORDS.slowDown : g?.why === "day" ? WORDS.dailyLimit : WORDS.siteLimit;
    return NextResponse.json({ error: fill(line, settings) }, { status: 429 });
  }

  const [{ data: profile }, { count: inventory }] = await Promise.all([
    sb.from("profiles").select("contact_id, role").eq("id", user.id).maybeSingle(),
    sb.from("listings").select("listing_key", { count: "exact", head: true }),
    rememberAssistant(sb, user, "used"),
  ]);
  // The agent's own sign-in can read every client, so it's held to the one page on screen: the
  // client they're viewing as, or the one deal they opened. Anything else is home search only.
  const contactId = profile?.role === "client" ? ((profile.contact_id as string | null) ?? null) : null;
  const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
  const as = profile?.role === "agent" && isId(body?.as) ? body.as : undefined;
  const dealIds = profile?.role === "client" ? undefined
    : profile?.role !== "agent" ? []
      : as ? ((await sb.from("deal_clients").select("deal_id").eq("contact_id", as)).data ?? []).map((l) => l.deal_id as string)
        : isId(body?.deal) ? [body.deal] : [];
  const key = (v: unknown) => (typeof v === "string" ? v.slice(0, 80) : "");
  const shownKeys = (Array.isArray(body?.shown) ? body.shown : []).map(key).filter(Boolean).slice(0, 6);
  const homeKey = key(body?.home);
  const [{ data: passed }, { data: rows }] = await Promise.all([
    contactId ? sb.from("listing_reactions").select("listing_key").eq("contact_id", contactId).eq("reaction", "pass") : Promise.resolve({ data: [] as { listing_key: string }[] }),
    shownKeys.length || homeKey ? sb.from("listings").select(LISTING_CARD_COLUMNS).in("listing_key", [...shownKeys, homeKey].filter(Boolean)) : Promise.resolve({ data: [] }),
  ]);
  const cards = (rows ?? []) as unknown as ListingCard[];
  const line = (k: string) => { const h = cards.find((x) => x.listing_key === k); return h && (h.source === "sample" || settings.share_listings) ? { id: k, home: shownAddress(h) } : null; };

  const ctx: Ctx = {
    db: sb, settings, contactId, dealIds, as, homesOpen: !!inventory, sources: [], known: [], papers: [], search: null, draft: null, used: [], home: homeKey || undefined, deal: key(body?.deal) || undefined,
    current: criteriaFrom(Object.fromEntries(new URLSearchParams(typeof body?.query === "string" ? body.query.slice(0, 1000) : "").entries())),
    hide: (passed ?? []).map((p) => p.listing_key),
  };
  delete ctx.current.picks;
  const history: ChatTurn[] = (Array.isArray(body?.history) ? body.history : []).slice(-12)
    .filter((h): h is ChatTurn => !!h && (h.role === "user" || h.role === "assistant") && typeof h.text === "string" && !!h.text.trim())
    .map((h) => ({ role: h.role, text: h.text.slice(0, 1500) }));
  while (history.length && history[0].role !== "user") history.shift();

  const model = practiceMode() ? practice : claude(settings);
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(out) {
      let open = true;
      const emit = (e: Event) => { if (open) try { out.enqueue(enc.encode(`${JSON.stringify(e)}\n`)); } catch { open = false; } };
      let cost = 0, r: Awaited<ReturnType<typeof answer>> | null = null, failed: string | null = null;
      try {
        r = await answer({
          model, settings, ctx, history, message, signal: req.signal,
          situation: {
            page: PAGES[String(body?.page)] ?? "their page", total: typeof body?.total === "number" ? body.total : null, homesOpen: ctx.homesOpen, canSeePage: !!contactId || !!dealIds?.length,
            shown: shownKeys.map(line).filter((x): x is { id: string; home: string } => !!x).map((x, i) => ({ n: i + 1, ...x })), home: homeKey ? line(homeKey) : null,
          },
        }, emit);
        cost = costOf(r.model, r.usage);
      } catch (e) {
        failed = req.signal.aborted ? "stopped" : e instanceof Error ? e.name : "error";
        if (!req.signal.aborted) console.error("assistant", failed, e instanceof Error ? e.message.slice(0, 200) : "");
        emit({ t: "error", v: fill(WORDS.trouble, settings) });
      }
      // Counts and cost only. A message that failed part-way is counted at a cautious flat cost.
      // Only the server's own key may fill these in, so nobody can run up the month's limit from a browser.
      // Without the key the row keeps its cautious starting cost.
      if (process.env.SUPABASE_SERVICE_ROLE_KEY) await supabaseAdmin().rpc("assistant_finish", {
        p_id: g.id, p_model: r?.model ?? (practiceMode() ? "practice" : settings.model), p_input: r ? r.usage.input + r.usage.cacheRead + r.usage.cacheWrite : 0, p_output: r?.usage.output ?? 0,
        p_cost: r ? cost : practiceMode() ? 0 : 0.03, p_tools: r?.tools ?? [], p_flags: failed ? [failed] : r?.flags ?? [],
      }).then(() => undefined, () => undefined);
      if (open) out.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, no-store", "X-Accel-Buffering": "no" } });
}
