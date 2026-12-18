import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";

// What a client sees after opening the link in a text: their deal only (enforced by the database).
export default async function DealPage() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: deals } = await sb.from("deals").select("id,kind,address,price,stage,stage_names,next_deadline_at,next_deadline_label,latest_update,latest_update_at").eq("status", "active");
  const deal = deals?.[0];
  const steps = deal ? (await sb.from("deal_steps").select("label,due_at,done").eq("deal_id", deal.id).order("sort")).data : [];
  const offers = deal?.kind === "sell" ? (await sb.from("offers").select("label,price,financing,concessions,est_costs,net_to_seller,status").eq("deal_id", deal.id)).data : [];
  const fmt = (n?: number | null) => (n == null ? "" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));

  return (
    <main className="wrap narrow">
      <p className="brand">Zack Yother <span>· Capstone Realty</span></p>
      {!deal ? <p>Nothing active right now. Text Zack anytime at 256-783-5077.</p> : (<>
        <p className="muted">{deal.kind === "sell" ? "Your sale" : "Your purchase"}</p>
        <h1>{deal.address}</h1>
        {deal.price && <p>{fmt(deal.price)}</p>}
        <div className="bar">{deal.stage_names.map((s: string, i: number) => <span key={s} className={i < deal.stage ? "on" : ""} title={s} />)}</div>
        <p><b>Step {deal.stage} of {deal.stage_names.length}:</b> {deal.stage_names[deal.stage - 1]}</p>
        {deal.next_deadline_label && <div className="card warn"><p className="muted">Next deadline</p><p><b>{deal.next_deadline_label}</b></p>
          {deal.next_deadline_at && <p>{new Date(deal.next_deadline_at).toLocaleString("en-US", { timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short" })}</p>}</div>}
        {deal.latest_update && <div className="card"><p className="muted">Latest from Zack</p><p>{deal.latest_update}</p></div>}
        {!!steps?.length && <><h2>Checklist</h2><ul className="rows">{steps.map((s, i) => <li key={i}><span>{s.done ? "✓" : "○"}</span><span>{s.label}</span></li>)}</ul></>}
        {!!offers?.length && <><h2>Offers</h2><div className="offers">{offers.map((o, i) => (
          <div key={i} className="card"><p className="muted">{o.label} · {o.financing}</p><p className="big">{fmt(o.price)}</p>
            <p className="muted">Costs about {fmt(o.est_costs)}</p><p><b>Net to you about {fmt(o.net_to_seller)}</b></p></div>
        ))}</div><p className="muted">Estimates only. Talk with Zack before deciding.</p></>}
      </>)}
      <p className="muted small">Zack Yother, Capstone Realty</p>
    </main>
  );
}
