"use server";
import { revalidatePath } from "next/cache";
import { requireAgent } from "@/lib/supabase-server";

// Cancel a scheduled text that hasn't gone out yet.
export async function cancelScheduled(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  await sb.from("messages").update({ status: "canceled" })
    .eq("id", String(form.get("id"))).eq("status", "scheduled");
  revalidatePath("/console/messages");
}
