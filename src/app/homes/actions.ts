"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { criteriaFrom, criteriaToQuery, describeCriteria } from "@/lib/mls";

// The signed-in client's own contact card. Reactions and saved searches hang off it,
// and the database only lets a client touch their own.
async function me() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await sb.from("profiles").select("contact_id").eq("id", user.id).single();
  return { sb, contactId: data?.contact_id as string | null };
}

const back = (form: FormData) => String(form.get("back") ?? "/homes");

// Like or pass on a home. Tapping the same choice again clears it.
export async function react(form: FormData) {
  const { sb, contactId } = await me();
  const key = String(form.get("listing_key") ?? "");
  const reaction = String(form.get("reaction") ?? "");
  if (!contactId || !key || !["like", "pass"].includes(reaction)) return;
  const { data: cur } = await sb.from("listing_reactions").select("reaction").eq("contact_id", contactId).eq("listing_key", key).maybeSingle();
  if (cur?.reaction === reaction) await sb.from("listing_reactions").delete().eq("contact_id", contactId).eq("listing_key", key);
  else await sb.from("listing_reactions").upsert({ contact_id: contactId, listing_key: key, reaction });
  revalidatePath("/homes");
  redirect(back(form));
}

export async function saveSearch(form: FormData) {
  const { sb, contactId } = await me();
  if (!contactId) return;
  const sp = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const c = criteriaFrom(sp);
  delete c.picks;
  await sb.from("saved_searches").insert({ contact_id: contactId, name: describeCriteria(c), criteria: c, alerts: true });
  revalidatePath("/homes");
  redirect(`/homes?${criteriaToQuery(c)}`);
}

export async function deleteSearch(form: FormData) {
  const { sb } = await me();
  await sb.from("saved_searches").delete().eq("id", String(form.get("id") ?? ""));
  revalidatePath("/homes");
  redirect("/homes");
}
