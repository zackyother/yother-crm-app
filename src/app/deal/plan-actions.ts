"use server";
import { supabaseServer } from "@/lib/supabase-server";

const WHAT: Record<string, string> = {
  buy: "Thinking about buying",
  sell: "Thinking about selling",
  both: "Thinking about selling and buying",
  curious: "Just curious for now",
  value: "Would like a home value check (market analysis)",
};

// "Tell Zack" on a page with no deal: lands on Zack's Today list in the CRM (the same list as
// questions from home search), so a no-deal client can raise their hand without a phone call.
// The database only lets a client add rows for their own contact, at most 15 a day.
export async function tellZack(what: string, note: string): Promise<{ ok: true } | { error: string }> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { error: "Please sign in again, or text Zack at 256-783-5077." };
  const { data: p } = await sb.from("profiles").select("contact_id").eq("id", user.id).maybeSingle();
  if (!p?.contact_id) return { error: "That didn't go through. Text Zack at 256-783-5077." };
  const head = WHAT[what];
  if (!head) return { error: "Pick one first." };
  const extra = note.trim().slice(0, 800);
  const body = `${head}.${extra ? ` "${extra}"` : ""} (from their RE Dashboard)`;
  const { error } = await sb.from("home_questions").insert({ contact_id: p.contact_id, kind: "question", body });
  if (error) return { error: error.message.includes("Too many") ? "You've sent a lot today. Text Zack at 256-783-5077 instead." : "That didn't go through. Try again, or text Zack at 256-783-5077." };
  return { ok: true };
}
