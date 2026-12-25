"use server";
import { requireAgent } from "@/lib/supabase-server";

// A short mark that changes when a text arrives, one changes state (sent, delivered) or a suggested
// reply is ready. The Messages screen asks for this and rereads the conversations only when it's new.
export async function messagesMark(): Promise<string | null> {
  const { sb, agent } = await requireAgent();
  if (!agent) return null;
  const [{ data: texts, error }, { data: drafts }] = await Promise.all([
    sb.from("messages").select("id,status").order("created_at", { ascending: false }).limit(25),
    sb.from("reply_drafts").select("id").eq("status", "pending").order("created_at", { ascending: false }).limit(5),
  ]);
  return error ? null : JSON.stringify([texts, drafts]);
}
