"use server";
import { revalidatePath } from "next/cache";
import { requireAgent } from "@/lib/supabase-server";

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

// Household: contacts with the same household name are offered together when one joins a deal.
export async function saveHousehold(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const household = String(form.get("household") ?? "").trim().slice(0, 120) || null;
  await sb.from("contacts").update({ household }).eq("id", String(form.get("id") ?? ""));
  revalidatePath("/console/contacts");
  revalidatePath("/console/deals");
}
