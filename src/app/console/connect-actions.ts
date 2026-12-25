"use server";
import { revalidatePath } from "next/cache";
import { requireAgent, supabaseAdmin } from "@/lib/supabase-server";
import { ANSWERED, CLEARED, HOLD_NOTE } from "@/lib/vault-mail";
import { isSide, SIDE_NOTE } from "@/lib/vault-rules";

// Clears a "Let's connect" request from Today once Zack has reached out.
export async function markConnectHandled(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  await sb.from("connect_requests").update({ handled_at: new Date().toISOString() }).eq("id", String(form.get("id") ?? ""));
  revalidatePath("/console");
}

// Clears a client's question or tour request about a home from Today once Zack has answered.
export async function markQuestionHandled(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  await sb.from("home_questions").update({ handled_at: new Date().toISOString() }).eq("id", String(form.get("id") ?? ""));
  revalidatePath("/console");
}

// Clears a vault email that couldn't be filed. The email itself stays in the vault inbox.
export async function dismissVaultItem(form: FormData) {
  const { agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  await supabaseAdmin().from("vault_mail_items").update({ status: "skipped", note: CLEARED, updated_at: new Date().toISOString() })
    .eq("id", String(form.get("id") ?? "")).in("status", ["no_deal", "failed"]).not("item_key", "like", "loop:%");
  revalidatePath("/console");
}

// Whose paper it is, when Zack has the buyer and the seller at one address and the name doesn't say. It
// files on the next check (within 15 minutes); until then he can change his answer.
export async function pickPaperSide(form: FormData) {
  const { agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const side = String(form.get("side") ?? "");
  if (!isSide(side)) throw new Error("Pick the buyer, the seller or both");
  const { error } = await supabaseAdmin().from("vault_mail_items").update({ side, updated_at: new Date().toISOString() })
    .eq("id", String(form.get("id") ?? "")).eq("status", "no_deal").eq("note", SIDE_NOTE);
  if (error) throw new Error("That didn't save. Try again.");
  revalidatePath("/console");
}

// Zack's answer on a Dotloop deal the vault hasn't seen before. Yes: its papers file on the next check
// (within 15 minutes), and so does everything he shares from it later. No: they never file. Undo asks again (papers already posted stay in
// the folder, where he can hide them).
export async function answerDotloopDeal(form: FormData) {
  const { agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const key = String(form.get("key") ?? ""), answer = String(form.get("answer") ?? "");
  if (!/^loop:(\d+|mail-[\w-]+)$/.test(key) || !["yes", "no", "undo"].includes(answer)) throw new Error("Not a Dotloop deal");
  const db = supabaseAdmin(), updated_at = new Date().toISOString();
  const set = async (status: string, was: string[], held: boolean) => {
    const q = db.from("vault_mail_items").update({ status, updated_at, note: held ? HOLD_NOTE : ANSWERED }).in("status", was);
    const { error } = await (held ? q.like("item_key", `%|${key}`) : q.eq("item_key", key));
    if (error) throw new Error("That didn't save. Try again.");
  };
  // Papers first, so an answer that only half saves can simply be given again.
  if (answer === "no") { await set("skipped", ["no_deal"], true); await set("skipped", ["no_deal"], false); }
  else { await set("no_deal", ["skipped"], true); await set(answer === "yes" ? "filed" : "no_deal", answer === "yes" ? ["no_deal"] : ["skipped", "filed"], false); }
  revalidatePath("/console");
}

// Household: contacts with the same household name are offered together when one joins a deal.
export async function saveHousehold(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const household = String(form.get("household") ?? "").trim().slice(0, 120) || null;
  await sb.from("contacts").update({ household }).eq("id", String(form.get("id") ?? ""));
  revalidatePath("/console/contacts");
  revalidatePath("/console/deals");
}
