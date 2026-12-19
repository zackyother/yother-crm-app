import type { SupabaseClient } from "@supabase/supabase-js";
import { firstName, shortAddress, type TemplateContext } from "@/lib/sms";
import { reachLine, summarizeReach, type ReachRow } from "@/lib/reach";

export const PORTAL_LINK = (process.env.APP_URL || "https://yother-crm-app.vercel.app").replace(/\/$/, "");

// What the text templates can fill in for one contact: their first name and, if they have an
// active deal, its address, latest update, next open step and next deadline.
export async function textContextFor(sb: SupabaseClient, contact: { id: string; name: string }): Promise<TemplateContext> {
  const { data: links } = await sb.from("deal_clients").select("deal_id").eq("contact_id", contact.id);
  const ids = (links ?? []).map((l) => l.deal_id);
  const { data: deal } = ids.length
    ? await sb.from("deals").select("id,kind,address,latest_update,next_deadline_label,next_deadline_at").in("id", ids).eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  let nextStep: string | null = null, reach: string | null = null;
  if (deal) {
    const { data: step } = await sb.from("deal_steps").select("label").eq("deal_id", deal.id).eq("done", false).order("sort").limit(1).maybeSingle();
    nextStep = step?.label ?? null;
    if (deal.kind === "sell") {
      const since = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10);
      const { data: rows } = await sb.from("listing_stats").select("stat_date,source,views,saves,shares,origin").eq("deal_id", deal.id).gte("stat_date", since);
      const s = summarizeReach((rows ?? []) as ReachRow[]);
      reach = s && s.week.views > 0 ? reachLine(s) : null;
    }
  }
  return {
    first: firstName(contact.name),
    address: shortAddress(deal?.address),
    link: PORTAL_LINK,
    update: deal?.latest_update ?? null,
    nextStep,
    reach,
    deadline: deal?.next_deadline_label ? `${deal.next_deadline_label}${deal.next_deadline_at ? ` is ${textDate(deal.next_deadline_at)}` : ""}` : null,
    kind: (deal?.kind as "buy" | "sell" | undefined) ?? undefined,
  };
}

// "Mon, Dec 22 at 5 PM": short enough to keep a text to one part.
export function textDate(iso: string) {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-US", { timeZone: "America/Chicago", weekday: "short", month: "short", day: "numeric" });
  const time = d.toLocaleTimeString("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" }).replace(":00", "");
  return `${day} at ${time}`;
}
