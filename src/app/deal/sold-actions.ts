"use server";
import { supabaseServer } from "@/lib/supabase-server";
import { todayCentral } from "@/lib/hub";
import { addressLine, checkAddress, wrapOpen } from "@/lib/sold";
import { splitAddress } from "./card-bits";

// A seller's new address, on its way to the agent's Today list. The database only lets a client add a
// line for themselves, at most 15 a day, and only shows them deals they're on: the home that was sold is
// looked up here and never taken from the browser. Nothing is texted or emailed.
export async function sendNewAddress(dealId: string, street: string, city: string, moving: string): Promise<{ ok: true } | { error: "needStreet" | "needCity" | "badDate" | "tooMany" | "trouble" }> {
  if (!/^[0-9a-f-]{36}$/i.test(String(dealId))) return { error: "trouble" };
  const today = todayCentral(), a = checkAddress({ street, city, moving }, today);
  if ("problem" in a) return { error: a.problem };
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { error: "trouble" };
  const [{ data: me }, { data: deal }] = await Promise.all([
    sb.from("profiles").select("contact_id").eq("id", user.id).maybeSingle(),
    sb.from("deals").select("address,kind,status,stage").eq("id", dealId).maybeSingle(),
  ]);
  if (!me?.contact_id || !deal || !wrapOpen(deal)) return { error: "trouble" };
  const { error } = await sb.from("home_questions").insert({ contact_id: me.contact_id, kind: "question", body: addressLine(splitAddress(deal.address)[0], a, today) });
  if (error) return { error: error.message.includes("Too many") ? "tooMany" : "trouble" };
  return { ok: true };
}
