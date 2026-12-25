import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-server";
import { plainText } from "@/lib/sms";

// Suggested replies (Zack, Dec 22). A scheduled check uses this to:
//   GET  -> read client texts from the last 7 days that still have no reply and no draft,
//           with the recent back-and-forth for each, so it can draft in Zack's tone.
//   POST -> save one draft { messageId, body }. A draft is only a suggestion: it waits in the
//           console's Messages screen until Zack taps Approve and send. Nothing sends from here.
// Only callers with the CRON_SECRET bearer token get in.
function allowed(req: Request) {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
}

type Msg = { id: string; contact_id: string | null; direction: string; body: string | null; created_at: string; status: string | null };

export async function GET(req: Request) {
  if (!allowed(req)) return new Response("Forbidden", { status: 403 });
  const db = supabaseAdmin();
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  const { data: inbound } = await db.from("messages")
    .select("id,contact_id,direction,body,created_at,status,contacts(name)")
    .eq("direction", "in").not("contact_id", "is", null).gte("created_at", since)
    .order("created_at", { ascending: false }).limit(50);
  const { data: drafts } = await db.from("reply_drafts").select("message_id").in("status", ["pending", "sent"]).gte("created_at", since);
  const drafted = new Set((drafts ?? []).map((d) => d.message_id));
  const waiting: unknown[] = [];
  const seen = new Set<string>();
  for (const m of (inbound ?? []) as unknown as (Msg & { contacts: { name: string } | null })[]) {
    // Only the newest unanswered text per client, and skip opt-in/opt-out keywords.
    if (seen.has(m.contact_id!)) continue;
    seen.add(m.contact_id!);
    if (drafted.has(m.id)) continue; // the newest one has its draft; never go back to an older one
    if (/^\s*(yes|start|stop|unsubscribe|cancel|end|quit|help|info)\s*$/i.test(m.body ?? "")) continue;
    const { data: thread } = await db.from("messages").select("direction,body,created_at")
      .eq("contact_id", m.contact_id!).neq("status", "scheduled").order("created_at", { ascending: false }).limit(10);
    // Already answered if Zack sent something after it.
    if ((thread ?? []).some((t) => t.direction === "out" && t.created_at > m.created_at)) continue;
    waiting.push({ messageId: m.id, contactId: m.contact_id, name: m.contacts?.name ?? null, text: m.body, at: m.created_at, thread: (thread ?? []).reverse() });
  }
  return NextResponse.json({ waiting });
}

export async function POST(req: Request) {
  if (!allowed(req)) return new Response("Forbidden", { status: 403 });
  const { messageId, body } = await req.json().catch(() => ({}));
  const text = plainText(String(body ?? "")).trim();
  if (!messageId || !text) return NextResponse.json({ error: "Missing messageId or body" }, { status: 400 });
  if (text.length > 640) return NextResponse.json({ error: "Keep it under 640 characters" }, { status: 400 });
  const db = supabaseAdmin();
  const { data: m } = await db.from("messages").select("id,contact_id,direction").eq("id", messageId).single();
  if (!m || m.direction !== "in" || !m.contact_id) return NextResponse.json({ error: "Not a client's text" }, { status: 404 });
  const { error } = await db.from("reply_drafts").insert({ message_id: m.id, contact_id: m.contact_id, body: text });
  if (error) return NextResponse.json({ error: error.code === "23505" ? "A draft is already waiting for this text" : error.message }, { status: 409 });
  return NextResponse.json({ ok: true });
}
