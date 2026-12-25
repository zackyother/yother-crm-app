"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { safeNext } from "@/lib/safe-next";
import { criteriaFrom, criteriaFromSaved, criteriaToQuery, describeCriteria, type Criteria } from "@/lib/mls";

// The signed-in client's own contact card. Hearts, passes, searches and questions hang off it,
// and the database only lets a client touch their own. Nothing here ever expires on its own.
async function me() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login?next=/homes");
  const { data } = await sb.from("profiles").select("contact_id").eq("id", user.id).single();
  return { sb, contactId: data?.contact_id as string | null };
}

const back = (form: FormData) => safeNext(form.get("back"), "/homes");

// Heart or pass. Tapping the same choice again clears it. Returns the new choice.
export async function setReaction(listingKey: string, reaction: "like" | "pass"): Promise<"like" | "pass" | null> {
  const { sb, contactId } = await me();
  if (!contactId || !listingKey || !["like", "pass"].includes(reaction)) return null;
  const { data: cur } = await sb.from("listing_reactions").select("reaction").eq("contact_id", contactId).eq("listing_key", listingKey).maybeSingle();
  if (cur?.reaction === reaction) {
    await sb.from("listing_reactions").delete().eq("contact_id", contactId).eq("listing_key", listingKey);
    return null;
  }
  await sb.from("listing_reactions").upsert({ contact_id: contactId, listing_key: listingKey, reaction });
  return reaction;
}

// Form version (works before the page's scripts load).
export async function react(form: FormData) {
  await setReaction(String(form.get("listing_key") ?? ""), String(form.get("reaction") ?? "") as "like" | "pass");
  revalidatePath("/homes");
  redirect(back(form));
}

export type SavedSearch = { id: string; name: string; query: string; isNew: number };

export async function saveSearch(query: string): Promise<SavedSearch | null> {
  const { sb, contactId } = await me();
  if (!contactId) return null;
  const c = criteriaFrom(Object.fromEntries(new URLSearchParams(query).entries()));
  delete c.picks;
  const name = describeCriteria(c);
  const { data } = await sb.from("saved_searches").insert({ contact_id: contactId, name, criteria: c, alerts: true }).select("id").single();
  return data ? { id: data.id, name, query: criteriaToQuery(c).toString(), isNew: 0 } : null;
}

export async function deleteSearch(id: string) {
  const { sb } = await me();
  await sb.from("saved_searches").delete().eq("id", id);
}

export async function markSearchSeen(id: string) {
  const { sb } = await me();
  await sb.from("saved_searches").update({ last_seen_at: new Date().toISOString() }).eq("id", id);
}

// Their last search and view, so they come back to it on any device, months later.
export async function rememberSearch(query: string, view: "list" | "map") {
  const { sb, contactId } = await me();
  if (!contactId) return;
  const c: Criteria = criteriaFromSaved(criteriaFrom(Object.fromEntries(new URLSearchParams(query).entries())));
  delete c.bounds;  // a dragged map area is for this visit; the filters are what they come back to
  await sb.from("home_search_state").upsert({ contact_id: contactId, criteria: c, view: view === "map" ? "map" : "list", updated_at: new Date().toISOString() });
}

// "Ask Zack about this home": lands on Zack's Today list in the CRM.
export async function askZack(listingKey: string | null, kind: "question" | "tour" | "offer", body: string): Promise<{ ok: true } | { error: string }> {
  const { sb, contactId } = await me();
  if (!contactId) return { error: "Only signed-in clients can send this. Text Zack at 256-783-5077." };
  const text = body.trim().slice(0, 1000);
  if (!text) return { error: "Add a few words first." };
  const { error } = await sb.from("home_questions").insert({ contact_id: contactId, listing_key: listingKey, kind: kind === "tour" || kind === "offer" ? kind : "question", body: text });
  if (error) return { error: error.message.includes("Too many") ? "You've sent a lot today. Text Zack at 256-783-5077 instead." : "That didn't go through. Try again, or text Zack at 256-783-5077." };
  return { ok: true };
}
