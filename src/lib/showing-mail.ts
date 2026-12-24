import type { SupabaseClient } from "@supabase/supabase-js";
import { addressKey, senderVerified } from "@/lib/vault-rules";
import { readShowingMail } from "@/lib/showing-rules";

// Reads ShowingTime's emails from the vault inbox and saves showings and feedback on the matching
// sale. Runs with the vault check, every 15 minutes, once vault_mail_settings.showing_sender is set.
// Reads only: it never opens a link in an email, and never texts or emails anyone.

type Part = { mimeType?: string; filename?: string; body?: { data?: string }; parts?: Part[] };
type Msg = { internalDate?: string; payload: Part & { headers?: { name: string; value: string }[] } };
type Get = <T>(path: string) => Promise<T>;
export type ShowingRun = { saved: number; waiting: number; skipped: number; failed: number; note?: string };

const htmlOf = (p: Part): string =>
  p.mimeType === "text/html" && p.body?.data && !p.filename ? Buffer.from(p.body.data, "base64url").toString("utf8") : (p.parts ?? []).map(htmlOf).join("\n");

export async function runShowingCheck(db: SupabaseClient, sender: string | null | undefined, gmail: Get, deadline: number): Promise<ShowingRun | null> {
  if (!sender) return null;
  const out: ShowingRun = { saved: 0, waiting: 0, skipped: 0, failed: 0 };

  const ids: string[] = [];
  for (let page: string | undefined, n = 0; n < 5; n++) {
    const q = encodeURIComponent(`from:${sender} newer_than:180d`);
    const list = await gmail<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?q=${q}&maxResults=100${page ? `&pageToken=${page}` : ""}`);
    ids.push(...(list.messages ?? []).map((m) => m.id));
    page = list.nextPageToken;
    if (!page) break;
  }
  if (!ids.length) return out;

  // Each email is read once. One about a home with no sale in the CRM waits, and is read again only
  // after a sale with that MLS number or address turns up.
  const seen = new Map<string, { status: string; mls_number: string | null; address: string | null }>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db.from("showing_mail").select("message_id,status,mls_number,address").in("message_id", ids.slice(i, i + 100));
    if (error) throw new Error(error.message);
    for (const r of data ?? []) seen.set(r.message_id, r);
  }
  const { data: sales } = await db.from("deals").select("mls_number,address,status").eq("kind", "sell").in("status", ["active", "closed"]);
  const mlsNos = new Set((sales ?? []).map((d) => d.mls_number).filter(Boolean)), keys = new Set((sales ?? []).map((d) => addressKey(d.address)).filter(Boolean));
  const todo = ids.filter((id) => {
    const s = seen.get(id);
    return !s || (s.status === "no_deal" && ((s.mls_number && mlsNos.has(s.mls_number)) || keys.has(addressKey(s.address))));
  });

  // Oldest first, so a booking is in before its feedback (the database copes with any order anyway).
  for (const id of todo.reverse()) {
    if (Date.now() > deadline) { out.note = "Stopped early; the next check carries on."; break; }
    const msg = await gmail<Msg>(`/messages/${id}?format=full`);
    const head = (n: string) => (msg.payload.headers ?? []).filter((x) => x.name.toLowerCase() === n).map((x) => x.value);
    const at = new Date(Number(msg.internalDate ?? Date.now())).toISOString();
    const done = async (status: "saved" | "no_deal" | "skipped" | "failed", note: string | null, about?: { mls?: string | null; address?: string | null }) => {
      const { error } = await db.from("showing_mail").upsert({ message_id: id, status, note, mls_number: about?.mls ?? null, address: about?.address ?? null, received_at: at, updated_at: new Date().toISOString() }, { onConflict: "message_id" });
      if (error) throw new Error(error.message);
      out[status === "no_deal" ? "waiting" : status]++;
    };
    // Google's own result comes first; anything lower down could have been written by the sender.
    if (head("from").length !== 1 || !senderVerified(head("from")[0], head("authentication-results").slice(0, 1), sender)) { await done("failed", "Couldn't confirm the email came from ShowingTime"); continue; }
    const r = readShowingMail(head("subject")[0] ?? "", htmlOf(msg.payload));
    if ("skip" in r) { await done("skipped", r.skip); continue; }
    if ("problem" in r) { await done("failed", r.problem, r); continue; }
    const e = r.ok;
    const { data, error } = await db.rpc("record_showing_event", {
      p_event: e.event, p_appt: e.appt, p_mls: e.mls, p_address: e.address, p_starts: e.starts, p_ends: e.ends, p_at: at,
      p_agent: e.agent, p_office: e.office, p_feedback: e.feedback, p_origin: "email",
    });
    if (error) throw new Error(error.message);
    await done((data as { status: string }).status === "no_deal" ? "no_deal" : "saved", null, e);
  }
  return out;
}
