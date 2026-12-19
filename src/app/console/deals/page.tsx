import { requireAgent } from "@/lib/supabase-server";
import { showCentral, toCentralInput } from "@/lib/time";
import { DealDocuments, type DealDoc } from "./deal-documents";
import {
  addClient, addOffer, addStep, deleteOffer, deleteStep, removeClient, saveDeal, setOfferStatus, toggleStep,
} from "./actions";

type Step = { id: string; label: string; due_at: string | null; done: boolean; sort: number };
type Offer = { id: string; label: string | null; price: number | null; financing: string | null; concessions: number | null; est_costs: number | null; net_to_seller: number | null; status: string };
type Deal = {
  id: string; kind: string; address: string | null; price: number | null; stage: number; stage_names: string[];
  next_deadline_label: string | null; next_deadline_at: string | null; latest_update: string | null;
  latest_update_at: string | null; closing_on: string | null; status: string; market_area: string | null;
  deal_clients: { contact_id: string; contacts: { name: string } | null }[];
  deal_steps: Step[]; offers: Offer[]; deal_documents: DealDoc[];
};

const fmt = (n?: number | null) => (n == null ? "" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));

// Deals: everything a client sees on their deal page. Change a step, deadline or offer here and their page changes.
export default async function Deals({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show = "active" } = await searchParams;
  const { sb } = await requireAgent();
  const [{ data }, { data: people }, { data: saleAreas }] = await Promise.all([
    sb.from("deals")
      .select("*, deal_clients(contact_id, contacts(name)), deal_steps(id,label,due_at,done,sort), offers(id,label,price,financing,concessions,est_costs,net_to_seller,status), deal_documents(id,category,label,file_name,size_bytes,visible_to_client,status,uploaded_at,error)")
      .eq("status", show === "closed" ? "closed" : "active")
      .order("created_at", { ascending: false }),
    sb.from("contacts").select("id,name").in("type", ["Buyer", "Seller"]).order("name"),
    sb.from("area_sales").select("area").limit(1000),
  ]);
  const deals = (data ?? []) as Deal[];
  const areas = [...new Set((saleAreas ?? []).map((r) => r.area as string))].sort();

  const ClientPicker = ({ name = "contact_id" }: { name?: string }) => (
    <select name={name}><option value="">Pick a client</option>{people?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
  );

  const DealForm = ({ d }: { d?: Deal }) => (
    <form action={saveDeal}>
      {d && <input type="hidden" name="id" value={d.id} />}
      <div className="grid2">
        <label>Address<input name="address" defaultValue={d?.address ?? ""} required /></label>
        <label>Buying or selling<select name="kind" defaultValue={d?.kind ?? "sell"}><option value="sell">Selling</option><option value="buy">Buying</option></select></label>
        <label>Price<input name="price" inputMode="numeric" defaultValue={d?.price ?? ""} /></label>
        <label>Area for recent sales<input name="market_area" defaultValue={d?.market_area ?? ""} placeholder="Madison" list="areas" /></label>
        <label>Where it stands<select name="stage" defaultValue={String(d?.stage ?? 1)}>
          {(d?.stage_names ?? ["Prep", "Listed", "Under contract", "Inspection", "Appraisal", "Closing"]).map((s, i) => <option key={s} value={i + 1}>{i + 1}. {s}</option>)}
        </select></label>
        <label>Next deadline<input name="next_deadline_label" defaultValue={d?.next_deadline_label ?? ""} placeholder="Appraiser visits" /></label>
        <label>Deadline date and time (Central)<input name="next_deadline_at" type="datetime-local" defaultValue={toCentralInput(d?.next_deadline_at)} /></label>
        <label>Closing date<input name="closing_on" type="date" defaultValue={d?.closing_on ?? ""} /></label>
        {d ? (
          <label>Status<select name="status" defaultValue={d.status}><option value="active">Active</option><option value="closed">Closed</option><option value="cancelled">Cancelled</option></select></label>
        ) : (
          <label>Client<ClientPicker /></label>
        )}
      </div>
      <label>Latest update for the client<textarea name="latest_update" rows={2} defaultValue={d?.latest_update ?? ""} /></label>
      {d?.latest_update_at && <p className="muted">Last changed {showCentral(d.latest_update_at)}</p>}
      {!d && <label className="check"><input type="checkbox" name="starter_steps" defaultChecked /> Start with the usual checklist (you can edit it after)</label>}
      <button>{d ? "Save" : "Add deal"}</button>
    </form>
  );

  return (
    <>
      <h1>Deals</h1>
      <datalist id="areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
      <p className="muted">
        {show === "closed" ? <><a href="/console/deals">Active deals</a> · Closed</> : <>Active · <a href="?show=closed">Closed deals</a></>}
      </p>
      {deals.length === 0 && <p className="muted">No {show === "closed" ? "closed" : "active"} deals yet.</p>}
      {deals.map((d) => {
        const steps = [...(d.deal_steps ?? [])].sort((a, b) => a.sort - b.sort);
        const left = steps.filter((s) => !s.done).length;
        return (
          <details key={d.id} className="card deal">
            <summary>
              <b>{d.address}</b>
              <span className="tag">Step {d.stage} of {d.stage_names.length}: {d.stage_names[d.stage - 1]}</span>
              <span className="muted">{d.deal_clients.map((c) => c.contacts?.name).filter(Boolean).join(", ") || "No client yet"}</span>
              {d.next_deadline_label && <span className="muted">{d.next_deadline_label}{d.next_deadline_at ? `, ${showCentral(d.next_deadline_at)}` : ""}</span>}
            </summary>

            <DealForm d={d} />

            <h3>Clients who can see this deal</h3>
            <ul className="rows">
              {d.deal_clients.map((c) => (
                <li key={c.contact_id}>
                  <a href={`/console/contacts?id=${c.contact_id}`}>{c.contacts?.name}</a>
                  <form action={removeClient}><input type="hidden" name="deal_id" value={d.id} /><input type="hidden" name="contact_id" value={c.contact_id} /><button className="link">Remove</button></form>
                </li>
              ))}
              <li><form action={addClient} className="inline"><input type="hidden" name="deal_id" value={d.id} /><ClientPicker /><button>Add</button></form></li>
            </ul>

            <h3>Checklist <span className="muted">· {left} of {steps.length} left</span></h3>
            <ul className="rows">
              {steps.map((s) => (
                <li key={s.id}>
                  <form action={toggleStep}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="done" value={String(s.done)} />
                    <button className="tick" aria-label={s.done ? "Mark not done" : "Mark done"}>{s.done ? "✓" : "○"}</button></form>
                  <span className={s.done ? "muted" : ""}>{s.label}</span>
                  <span className="muted">{showCentral(s.due_at)}</span>
                  <form action={deleteStep}><input type="hidden" name="id" value={s.id} /><button className="link">Delete</button></form>
                </li>
              ))}
              <li>
                <form action={addStep} className="inline">
                  <input type="hidden" name="deal_id" value={d.id} />
                  <input name="label" placeholder="New step, like Termite letter" required />
                  <input name="due_at" type="datetime-local" aria-label="Due (Central)" />
                  <button>Add step</button>
                </form>
              </li>
            </ul>

            <DealDocuments dealId={d.id} docs={d.deal_documents ?? []} />

            {d.kind === "sell" && (<>
              <h3>Offers</h3>
              <ul className="rows">
                {d.offers.map((o) => (
                  <li key={o.id}>
                    <span><b>{fmt(o.price)}</b> {o.label} <span className="muted">{o.financing}</span></span>
                    <span className="muted">Net about {fmt(o.net_to_seller)}</span>
                    <form action={setOfferStatus} className="inline">
                      <input type="hidden" name="id" value={o.id} />
                      <select name="status" defaultValue={o.status}><option value="open">Open</option><option value="countered">Countered</option><option value="approved">Accepted</option><option value="declined">Declined</option></select>
                      <button className="link">Save</button>
                    </form>
                    <form action={deleteOffer}><input type="hidden" name="id" value={o.id} /><button className="link">Delete</button></form>
                  </li>
                ))}
                <li>
                  <form action={addOffer} className="inline wrap-row">
                    <input type="hidden" name="deal_id" value={d.id} />
                    <input name="label" placeholder="Buyer or label" />
                    <input name="price" placeholder="Price" inputMode="numeric" required />
                    <input name="financing" placeholder="Conventional, FHA, cash" />
                    <input name="concessions" placeholder="Concessions" inputMode="numeric" />
                    <input name="est_costs" placeholder="Your est. costs" inputMode="numeric" />
                    <input name="earnest_money" placeholder="Earnest money" inputMode="numeric" />
                    <input name="inspection_days" placeholder="Inspection days" inputMode="numeric" />
                    <label className="mini">Closing date<input name="close_on" type="date" /></label>
                    <button>Add offer</button>
                  </form>
                </li>
              </ul>
              <p className="muted">Net to seller is the price less concessions and your estimated costs. The client sees these on their deal page.</p>
            </>)}
          </details>
        );
      })}
      <h2>New deal</h2>
      <div className="card"><DealForm /></div>
    </>
  );
}
