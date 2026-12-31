"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/supabase-server";
import { fromCentral } from "@/lib/time";

async function agentOnly() {
  const { sb, agent } = await requireAgent();
  if (!agent) throw new Error("Not allowed");
  return sb;
}
const text = (form: FormData, k: string) => String(form.get(k) ?? "").trim();
const done = () => { revalidatePath("/console/deals"); revalidatePath("/console"); revalidatePath("/deal"); revalidatePath("/console/listings"); revalidatePath("/console/buyers"); };

// Add several clients at once (a household).
export async function addClients(form: FormData) {
  const sb = await agentOnly();
  const dealId = text(form, "deal_id");
  const ids = form.getAll("contact_id").map(String).filter(Boolean);
  if (ids.length) await sb.from("deal_clients").upsert(ids.map((contact_id) => ({ deal_id: dealId, contact_id })));
  done();
}

// Link the selling and buying sides of one property. Only Zack sees the link.
export async function linkDeals(form: FormData) {
  const sb = await agentOnly();
  const a = text(form, "deal_id"), b = text(form, "other_id");
  if (!a || !b) return;
  const { data } = await sb.from("deals").select("id, kind").in("id", [a, b]);
  const sell = data?.find((d) => d.kind === "sell"), buy = data?.find((d) => d.kind === "buy");
  if (!sell || !buy) return;
  await sb.from("deal_links").upsert({ sell_deal_id: sell.id, buy_deal_id: buy.id });
  done();
}

export async function unlinkDeals(form: FormData) {
  const sb = await agentOnly();
  await sb.from("deal_links").delete().eq("sell_deal_id", text(form, "sell_id"));
  done();
}

// Dates both sides share. Set once here and both deal pages change: the closing date and the
// due time of the matching checklist step on each side (added if a side doesn't have it).
const SHARED: { key: string; label: string; match: RegExp }[] = [
  { key: "inspection", label: "Inspection", match: /^inspection/i },
  { key: "appraisal", label: "Appraisal", match: /^appraisal/i },
  { key: "walkthrough", label: "Final walk-through", match: /^final walk/i },
  { key: "closing", label: "Closing", match: /^closing/i },
];

export async function saveSharedDates(form: FormData) {
  const sb = await agentOnly();
  const ids = [text(form, "sell_id"), text(form, "buy_id")];
  const { data: link } = await sb.from("deal_links").select("sell_deal_id").eq("sell_deal_id", ids[0]).eq("buy_deal_id", ids[1]).maybeSingle();
  if (!link) return;
  const closingOn = text(form, "closing_on") || null;
  await sb.from("deals").update({ closing_on: closingOn }).in("id", ids);
  for (const dealId of ids) {
    const { data: steps } = await sb.from("deal_steps").select("id, label, sort").eq("deal_id", dealId).order("sort");
    let lastSort = steps?.length ? steps[steps.length - 1].sort : -1;
    for (const s of SHARED) {
      const raw = text(form, s.key);
      // A closing with no time given is a whole day (midnight Central), never a made-up 9:00 AM.
      const due = s.key === "closing" && !raw && closingOn ? fromCentral(`${closingOn}T00:00`) : fromCentral(raw);
      const step = steps?.find((x) => s.match.test(x.label));
      if (step) await sb.from("deal_steps").update({ due_at: due }).eq("id", step.id);
      else if (due) await sb.from("deal_steps").insert({ deal_id: dealId, label: s.label, due_at: due, sort: ++lastSort });
    }
  }
  done();
}

// Listings and buyers: going under contract starts the deal (the database does the work and
// never makes a second one unless asked). Opens the deal afterwards.
export async function startDeal(form: FormData) {
  const sb = await agentOnly();
  const kind = text(form, "kind");
  const id = text(form, "id");
  const force = text(form, "force") === "1";
  const { data, error } = kind === "listing"
    ? await sb.rpc("start_deal_from_listing", { p_property: id, p_force: force })
    : await sb.rpc("start_deal_from_buyer_home", { p_home: id, p_force: force });
  if (error || !data) throw new Error("Couldn't start the deal");
  done();
  redirect(`/console/deals?open=${(data as { deal_id: string }).deal_id}`);
}
