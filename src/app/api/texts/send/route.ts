import { NextResponse } from "next/server";
import { requireAgent } from "@/lib/supabase-server";
import { canText } from "@/lib/texting";
import { deliver } from "@/lib/outbound";
import { plainText, STOP_FOOTER } from "@/lib/sms";

// Zack sends one text to one contact from the console, now or at a set time.
// Only the signed-in agent can call this, and only to a contact who opted in.
export async function POST(req: Request) {
  const { sb, agent } = await requireAgent();
  if (!agent) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

  const { contactId, body: rawBody, mediaUrl, scheduledFor } = await req.json();
  if (!contactId || !rawBody?.trim()) return NextResponse.json({ error: "Missing contact or text" }, { status: 400 });
  // Curly quotes and long dashes from a phone keyboard would split one text into three parts.
  let body = plainText(String(rawBody)).trim();

  const { data: c } = await sb.from("contacts")
    .select("id, phone, sms_opted_in_at, sms_opted_out_at").eq("id", contactId).single();
  if (!c || !canText(c)) return NextResponse.json({ error: "This contact hasn't opted in to texts" }, { status: 409 });

  // The first text to anyone carries the opt-out line, as carriers expect.
  const { count } = await sb.from("messages").select("id", { count: "exact", head: true }).eq("contact_id", c.id).eq("direction", "out");
  if (!count && !/\bSTOP\b/.test(body)) body = `${body}\n${STOP_FOOTER}`;

  if (scheduledFor) {
    const when = new Date(scheduledFor);
    if (isNaN(when.getTime()) || when.getTime() < Date.now() + 60_000) {
      return NextResponse.json({ error: "Pick a time at least a minute from now" }, { status: 400 });
    }
    // Saved for later. The sender checks opt-in again right before it goes out.
    await sb.from("messages").insert({
      contact_id: c.id, direction: "out", body, media_url: mediaUrl ?? null,
      status: "scheduled", scheduled_for: when.toISOString(), approved_by_agent: true,
    });
    return NextResponse.json({ ok: true, scheduled: true });
  }

  const r = await deliver(sb, c, body, mediaUrl);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 409 });
  await sb.from("messages").insert({
    contact_id: c.id, direction: "out", body, media_url: mediaUrl ?? null,
    twilio_sid: r.sid, status: r.status, approved_by_agent: true,
  });
  return NextResponse.json({ ok: true, sid: r.sid, test: r.status === "test" });
}
