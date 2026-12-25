import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-server";
import { deliver, textingReady } from "@/lib/outbound";

// Runs every minute on the live site (see vercel.json). Sends texts Zack scheduled whose
// time has come. Vercel sends CRON_SECRET as a bearer token, so nobody else can trigger it.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Forbidden", { status: 403 });
  }
  // Until Twilio is connected, scheduled texts simply wait.
  if (!textingReady() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ waiting: true });

  const db = supabaseAdmin();
  const { data: due } = await db.from("messages")
    .select("id, body, media_url, contact_id")
    .eq("status", "scheduled").eq("direction", "out").eq("approved_by_agent", true)
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for").limit(25);

  // A run that was cut off between claiming a text and hearing back would leave it on "Sending…" for
  // good. After 15 minutes it shows as not delivered, so Zack knows to check. It's never sent again by itself.
  await db.from("messages").update({ status: "failed" }).eq("status", "sending").eq("direction", "out").is("twilio_sid", null)
    .lt("scheduled_for", new Date(Date.now() - 15 * 60_000).toISOString());

  let sent = 0, skipped = 0;
  for (const m of due ?? []) {
    // Claim the row first so two runs can never send the same text twice.
    const { data: claimed } = await db.from("messages").update({ status: "sending" })
      .eq("id", m.id).eq("status", "scheduled").select("id");
    if (!claimed?.length) continue;

    const { data: c } = await db.from("contacts")
      .select("id, phone, sms_opted_in_at, sms_opted_out_at").eq("id", m.contact_id).single();
    try {
      // Same rule as the reply box: opted in, or (when that setting is on) texted Zack first; never after STOP.
      const { data: why } = c ? await db.rpc("reply_block_reason", { p_contact: c.id }) : { data: "Contact is gone" };
      const r = !c ? { error: "Contact is gone" } : why ? { error: String(why) } : await deliver(db, c, m.body ?? "", m.media_url, true);
      if ("error" in r) {
        await db.from("messages").update({ status: "failed" in r ? "failed" : "skipped" }).eq("id", m.id);
        skipped++;
      } else {
        await db.from("messages").update({ status: r.status, twilio_sid: r.sid }).eq("id", m.id);
        sent++;
      }
    } catch {
      await db.from("messages").update({ status: "failed" }).eq("id", m.id);
    }
  }
  return NextResponse.json({ sent, skipped });
}
