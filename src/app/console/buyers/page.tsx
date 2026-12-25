import { requireAgent } from "@/lib/supabase-server";
import { ContractLine } from "../contract-line";

// Buyers: each buyer's search criteria and the homes you've sent them (was the Buyers tab).
// When an offer is accepted, the home goes Under contract and a buying deal starts; the buyer stays here.
export default async function Buyers() {
  const { sb } = await requireAgent();
  const { data } = await sb.from("contacts").select("id,name,stage,criteria,buyer_homes(id,address,price,status,sent_on,listing_key,deals(id,status))").eq("type", "Buyer").order("name");
  // Pictures clients took in front of a home and chose to keep.
  const { data: pics } = await sb.from("home_pictures").select("id,contact_id,listing_key");
  const pic = new Map((pics ?? []).map((x) => [`${x.contact_id}|${x.listing_key}`, x.id as string]));
  return (
    <>
      <h1>Buyers</h1>
      {data?.map((b) => {
        const c = (b.criteria ?? {}) as { areas?: string; min?: number; max?: number; beds?: number; notes?: string };
        return (
          <article key={b.id} className="card">
            <h2><a href={`/console/contacts?id=${b.id}`}>{b.name}</a> {b.stage === "Under contract" && <span className="tag">Under contract</span>}</h2>
            <p className="muted">{[c.areas, c.min || c.max ? `$${c.min ?? 0}–$${c.max ?? "any"}` : "", c.beds ? `${c.beds}+ beds` : ""].filter(Boolean).join(" · ")}</p>
            {!!b.buyer_homes?.length && <ul className="rows">{b.buyer_homes.map((h) => {
              const deal = (h.deals ?? []).find((d) => d.status === "active") ?? (h.deals ?? []).find((d) => d.status === "closed");
              return (
                <li key={h.id}>
                  <span>{h.address}</span><span className="tag">{h.status}</span><span className="muted">{h.sent_on}</span>{pic.has(`${b.id}|${h.listing_key}`) && <a href={`/api/homes/picture/${pic.get(`${b.id}|${h.listing_key}`)}`} target="_blank" rel="noopener">Their picture</a>}
                  <ContractLine kind="home" id={h.id} status={h.status} dealId={deal?.id} dealOpen={deal?.status === "active"} canStart={["Toured", "Offer", "Liked", "Under contract"].includes(h.status ?? "")} />
                </li>
              );
            })}</ul>}
          </article>
        );
      })}
    </>
  );
}
