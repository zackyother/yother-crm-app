import { requireAgent } from "@/lib/supabase-server";
import { ContractLine } from "../contract-line";
import { ReachPanel } from "../reach/reach-panel";
import type { ReachRow } from "@/lib/reach";

const STATUSES = ["Coming soon", "Active", "Pending", "Sold", "Withdrawn", "Expired"];
const label = (s: string | null) => (s === "Pending" ? "Under contract" : s ?? "");
const money = (n: number | null) => (n == null ? "" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));

// Listings: your properties with status filter and recent activity (was the Listings tab).
// Going under contract starts a selling deal with the listing's sellers on it; the listing stays here.
export default async function Listings({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "" } = await searchParams;
  const { sb } = await requireAgent();
  let q = sb.from("properties").select("id,address,city,status,list_price,list_date,mls,property_activity(happened_on,kind,value,note),listing_stats(stat_date,source,views,saves,shares,origin),deals(id,status)").order("list_date", { ascending: false });
  if (status) q = q.eq("status", status);
  const { data } = await q;
  return (
    <>
      <h1>Listings</h1>
      <form className="filters">
        <select name="status" defaultValue={status}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
        <button>Filter</button>
      </form>
      {data?.map((p) => {
        const act = [...(p.property_activity ?? [])].sort((a, b) => (a.happened_on < b.happened_on ? 1 : -1)).slice(0, 3);
        const deal = (p.deals ?? []).find((d) => d.status === "active") ?? (p.deals ?? []).find((d) => d.status === "closed");
        return (
          <article key={p.id} className="card">
            <h2>{p.address}{p.city ? `, ${p.city}` : ""}</h2>
            <p><span className="tag">{label(p.status)}</span> {money(p.list_price)} <span className="muted">{p.mls ? `MLS ${p.mls}` : ""} {p.list_date ? `· listed ${p.list_date}` : ""}</span></p>
            <ContractLine kind="listing" id={p.id} status={p.status} dealId={deal?.id} dealOpen={deal?.status === "active"} canStart={p.status === "Active" || p.status === "Coming soon" || p.status === "Pending"} />
            {!!act.length && <ul className="rows">{act.map((a, i) => <li key={i}><span className="muted">{a.happened_on}</span><span>{a.kind}{a.value != null ? ` ${a.value}` : ""}</span><span>{a.note}</span></li>)}</ul>}
            <ReachPanel rows={(p.listing_stats ?? []) as ReachRow[]} address={[p.address, p.city].filter(Boolean).join(", ")} />
          </article>
        );
      })}
    </>
  );
}
