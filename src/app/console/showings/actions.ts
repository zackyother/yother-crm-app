"use server";
import { revalidatePath } from "next/cache";
import { requireAgent } from "@/lib/supabase-server";

const done = () => { revalidatePath("/console"); revalidatePath("/console/deals"); revalidatePath("/deal"); };

// Share (with Zack's wording), keep private, or put back to unread. Nothing is texted.
export async function reviewFeedback(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const review = String(form.get("review") ?? "");
  if (!["new", "shared", "hidden"].includes(review)) throw new Error("Pick share or keep private");
  const { error } = await sb.rpc("review_showing_feedback", { p_showing: String(form.get("id") ?? ""), p_review: review, p_comment: String(form.get("comment") ?? "") });
  if (error) throw new Error(error.message);
  done();
}

// Booked, but nobody came: it leaves the seller's count.
export async function setNotShown(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const { error } = await sb.from("listing_showings").update({ not_shown: form.get("not_shown") === "1", updated_at: new Date().toISOString() }).eq("id", String(form.get("id") ?? ""));
  if (error) throw new Error(error.message);
  done();
}

export async function setShowShowings(form: FormData) {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  const { error } = await sb.from("deals").update({ show_showings: form.get("show") === "1" }).eq("id", String(form.get("deal_id") ?? ""));
  if (error) throw new Error(error.message);
  done();
}
