import { requireAgent } from "@/lib/supabase-server";
import { saveDeal } from "./actions";

// Deals: what clients see on their deal page. Update a step or deadline here and their page changes.
export default async function Deals() {
  const { sb } = await requireAgent();
  const [{ data: deals }, { data: people }] = await Promise.all([
    sb.from("deals").select("*, deal_clients(contact_id, contacts(name))").eq("status", "active").order("created_at", { ascending: false }),
    sb.from("contacts").select("id,name").in("type", ["Buyer", "Seller"]).order("name"),
  ]);
  const Form = ({ d }: { d?: Record<string, unknown> }) => (
    <form action={saveDeal} className="card">
      {d && <input type="hidden" name="id" value={String(d.id)} />}
      <div className="grid2">
        <label>Address<input name="address" defaultValue={(d?.address as string) ?? ""} required /></label>
        <label>Buying or selling<select name="kind" defaultValue={(d?.kind as string) ?? "sell"}><option value="sell">Selling</option><option value="buy">Buying</option></select></label>
        <label>Price<input name="price" inputMode="numeric" defaultValue={(d?.price as number) ?? ""} /></label>
        <label>Step (1 to 6)<input name="stage" type="number" min={1} max={6} defaultValue={(d?.stage as number) ?? 1} /></label>
        <label>Next deadline<input name="next_deadline_label" defaultValue={(d?.next_deadline_label as string) ?? ""} placeholder="Appraiser visits" /></label>
        <label>Deadline date and time<input name="next_deadline_at" type="datetime-local" /></label>
        <label>Closing date<input name="closing_on" type="date" defaultValue={(d?.closing_on as string) ?? ""} /></label>
        {!d && <label>Client<select name="contact_id"><option value="">Pick a client</option>{people?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      </div>
      <label>Latest update for the client<textarea name="latest_update" rows={2} defaultValue={(d?.latest_update as string) ?? ""} /></label>
      <button>{d ? "Save" : "Add deal"}</button>
    </form>
  );
  return (
    <>
      <h1>Deals</h1>
      {deals?.map((d) => (
        <div key={d.id}>
          <h2>{d.address} <span className="muted">· {(d.deal_clients ?? []).map((c: { contacts: { name: string } | null }) => c.contacts?.name).filter(Boolean).join(", ")}</span></h2>
          <Form d={d} />
        </div>
      ))}
      <h2>New deal</h2>
      <Form />
    </>
  );
}
