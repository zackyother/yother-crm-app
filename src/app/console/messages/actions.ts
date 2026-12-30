"use server";
import { revalidatePath } from "next/cache";
import { requireAgent } from "@/lib/supabase-server";
import { deliver } from "@/lib/outbound";
import { plainText, STOP_FOOTER } from "@/lib/sms";
import { centralToday } from "@/lib/time";

// Cancel a scheduled text that hasn't gone out yet.
export async function cancelScheduled(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  await sb.from("messages").update({ status: "canceled" })
    .eq("id", String(form.get("id"))).eq("status", "scheduled");
  revalidatePath("/console/messages");
}

// Reply box in a conversation (Zack, Dec 22). Sends right away. Who may get a reply is decided by
// reply_block_reason() in the database (opted in, or texted Zack first; never after STOP).
// On a Sunday (Central time) it only sends once he confirms. A suggested reply in the box is
// marked sent when it goes.
export async function sendReply(contactId: string, text: string, draftId: string | null, sundayOk: boolean): Promise<{ ok?: true; test?: boolean; sunday?: true; error?: string; body?: string }> {
  const { sb, agent } = await requireAgent();
  if (!agent) return { error: "Not allowed" };
  const isSunday = new Date(`${centralToday()}T12:00:00Z`).getUTCDay() === 0;
  if (isSunday && !sundayOk) return { sunday: true };
  let body = plainText(text).trim();
  if (!body) return { error: "The reply is empty" };
  if (body.length > 640) return { error: "Keep it under 640 characters" };
  const { data: why, error: whyErr } = await sb.rpc("reply_block_reason", { p_contact: contactId });
  if (whyErr) return { error: "Couldn't check this contact just now. Try again." };
  if (why) return { error: String(why) };
  const { data: c } = await sb.from("contacts").select("id, phone, sms_opted_in_at, sms_opted_out_at").eq("id", contactId).single();
  if (!c) return { error: "That contact is gone" };
  const { count } = await sb.from("messages").select("id", { count: "exact", head: true })
    .eq("contact_id", c.id).eq("direction", "out").not("status", "in", "(scheduled,canceled,skipped)");
  if (!count && !/\bSTOP\b/.test(body)) body = `${body}\n${STOP_FOOTER}`;
  const r = await deliver(sb, c, body, null, true);
  if ("error" in r) return { error: r.error };
  const { data: sent } = await sb.from("messages").insert({
    contact_id: c.id, direction: "out", body, twilio_sid: r.sid, status: r.status, approved_by_agent: true,
  }).select("id").single();
  if (draftId) await sb.from("reply_drafts").update({ status: "sent", body, sent_message_id: sent?.id ?? null, decided_at: new Date().toISOString() }).eq("id", draftId).eq("status", "pending");
  revalidatePath("/console/messages");
  return { ok: true, test: r.status === "test", body };
}
