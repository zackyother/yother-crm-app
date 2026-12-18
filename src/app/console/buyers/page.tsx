import { requireAgent } from "@/lib/supabase-server";

// Buyers: each buyer's search criteria and the homes you've sent them (was the Buyers tab).
export default async function Buyers() {
  const { sb } = await requireAgent();
  const { data } = await sb.from("contacts").select("id,name,criteria,buyer_homes(address,price,status,sent_on)").eq("type", "Buyer").order("name");
  return (
    <>
      <h1>Buyers</h1>
      {data?.map((b) => {
        const c = (b.criteria ?? {}) as { areas?: string; min?: number; max?: number; beds?: number; notes?: string };
        return (
          <article key={b.id} className="card">
            <h2><a href={`/console/contacts?id=${b.id}`}>{b.name}</a></h2>
            <p className="muted">{[c.areas, c.min || c.max ? `$${c.min ?? 0}–$${c.max ?? "any"}` : "", c.beds ? `${c.beds}+ beds` : ""].filter(Boolean).join(" · ")}</p>
            {!!b.buyer_homes?.length && <ul className="rows">{b.buyer_homes.map((h, i) => <li key={i}><span>{h.address}</span><span className="tag">{h.status}</span><span className="muted">{h.sent_on}</span></li>)}</ul>}
          </article>
        );
      })}
    </>
  );
}
