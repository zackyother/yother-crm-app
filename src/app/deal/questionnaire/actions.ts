"use server";
import { supabaseServer } from "@/lib/supabase-server";
import { describeCriteria } from "@/lib/mls";
import { cleanAnswers, missingAll, wishToCriteria, type FormKind } from "@/lib/forms";

const TROUBLE = "That didn't save. Check your connection and try again, or text Zack at 256-783-5077.";
type Out = { ok: true; missing?: undefined } | { error: string; missing?: string[] };

// Saves the answers a client just changed. The database checks they're on this deal
// (save_client_form, migration 0029) and merges them with what's already there.
export async function saveForm(deal: string, kind: FormKind, answers: unknown, step: number): Promise<Out> {
  if (kind !== "sell" && kind !== "buy") return { error: TROUBLE };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("save_client_form", { p_deal: deal, p_kind: kind, p_answers: cleanAnswers(kind, answers), p_step: Math.trunc(Number(step)) || 0 });
  return error ? { error: TROUBLE } : { ok: true };
}

// "Send to Zack": saves the last page, checks nothing required is missing, turns a buyer's list
// into a saved home search, then marks it sent (one line on Zack's Today list).
export async function sendForm(deal: string, kind: FormKind, answers: unknown): Promise<Out> {
  const saved = await saveForm(deal, kind, answers, 0);
  if ("error" in saved) return saved;
  const sb = await supabaseServer();
  const { data: form } = await sb.from("client_forms").select("answers,saved_search_id").eq("deal_id", deal).eq("kind", kind).maybeSingle();
  if (!form) return { error: TROUBLE };
  const all = cleanAnswers(kind, form.answers);
  const missing = missingAll(kind, all);
  if (missing.length) return { error: `Still needed: ${missing.map((f) => f.l.toLowerCase()).join(", ")}.`, missing: missing.map((f) => f.k) };

  let search: string | null = null;
  if (kind === "buy") {
    const criteria = wishToCriteria(all);
    const row = { name: `My wish list: ${describeCriteria(criteria)}`.slice(0, 200), criteria };
    if (form.saved_search_id) {
      // Changing the list updates the same search. If someone else on the deal made it, they keep theirs.
      const { data } = await sb.from("saved_searches").update(row).eq("id", form.saved_search_id).select("id");
      search = (data?.[0]?.id as string | undefined) ?? null;
    }
    if (!search) {
      const { data: { user } } = await sb.auth.getUser();
      const { data: me } = user ? await sb.from("profiles").select("contact_id").eq("id", user.id).maybeSingle() : { data: null };
      if (me?.contact_id) {
        const { data } = await sb.from("saved_searches").insert({ contact_id: me.contact_id, alerts: true, ...row }).select("id").single();
        search = (data?.id as string | undefined) ?? null;
      }
    }
  }
  const { error } = await sb.rpc("save_client_form", { p_deal: deal, p_kind: kind, p_answers: {}, p_step: 0, p_submit: true, p_search: search });
  return error ? { error: TROUBLE } : { ok: true };
}
