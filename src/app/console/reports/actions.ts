"use server";
import { revalidatePath } from "next/cache";
import { requireAgent } from "@/lib/supabase-server";
import { centralToday } from "@/lib/time";

// Record a buyer report as sent (you sent it yourself) and clear the draft from the contact.
export async function markReportSent(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const contactId = String(form.get("contact_id") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (!contactId || !body) return;
  await sb.from("reports").insert({ contact_id: contactId, sent_on: centralToday(), body });
  await sb.from("contacts").update({ report_draft: null }).eq("id", contactId);
  revalidatePath("/console/reports");
}
