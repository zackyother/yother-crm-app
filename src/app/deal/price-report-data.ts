import { redirect } from "next/navigation";
import { getMlsSettings } from "@/lib/mls";
import { readPriceReport, type PriceReport } from "@/lib/price-report";
import { who } from "@/lib/snap-wording";
import { signedIn, signInCookie, supabaseServer } from "@/lib/supabase-server";

const ID = /^[0-9a-f-]{36}$/i;
type SB = Awaited<ReturnType<typeof supabaseServer>>;

// The price report for one deal, or null when this database doesn't have them yet (then the card and
// the link stay off).
export async function priceReport(sb: SB, dealId: string): Promise<PriceReport | null> {
  const { data, error } = await sb.from("deals").select("price_report").eq("id", dealId).maybeSingle();
  return error || !data ? null : readPriceReport(data.price_report);
}

// Everything the price page needs, asked for at once. The database only returns the person's own
// deals. The agent sees it read only.
export async function openPricePage(sp: { deal?: string; as?: string }) {
  if (!(await signInCookie())) redirect("/login?next=/deal");
  if (!sp.deal || !ID.test(sp.deal)) redirect("/deal");
  const sb = await supabaseServer();
  const [{ user, me }, { data: deal }, price, settings, { data: firstName }] = await Promise.all([
    signedIn(),
    sb.from("deals").select("id,kind,status,stage,listing_key,price").eq("id", sp.deal).maybeSingle(),
    priceReport(sb, sp.deal),
    getMlsSettings(sb),
    sb.rpc("my_first_name"),
  ]);
  if (!user) redirect("/login?next=/deal");
  const agent = me?.role === "agent";
  const as = agent && sp.as && ID.test(sp.as) ? sp.as : null;
  const back = `/deal?deal=${sp.deal}${as ? `&as=${as}` : ""}`;
  if (!deal || !price) redirect("/deal");
  if (deal.kind !== "sell" || deal.status !== "active" || deal.stage !== 1 || deal.listing_key) redirect(back);
  return { deal: { id: deal.id as string, price: deal.price == null ? null : Number(deal.price) }, price, agent, as, back, w: who(settings), firstName: firstName as string | null };
}
