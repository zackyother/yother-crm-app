import { requireAgent } from "@/lib/supabase-server";
import { localNews, NEWS_SOURCE } from "@/lib/news";
import { addSale, deleteNote, deleteSale, pasteSales, saveNote } from "./actions";

const fmt = (n?: number | null) => (n == null ? "" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));

// Market: what clients see on their Market tab. Your notes, recent sales by area, and local headlines.
export default async function Market() {
  const { sb } = await requireAgent();
  const [{ data: notes }, { data: sales }, news] = await Promise.all([
    sb.from("market_notes").select("*").order("created_at", { ascending: false }),
    sb.from("area_sales").select("*").order("sold_on", { ascending: false }).limit(300),
    localNews(5),
  ]);
  const areas = [...new Set((sales ?? []).map((s) => s.area as string))].sort();
  return (
    <>
      <h1>Market</h1>
      <p className="muted">Clients see this on the Market tab of their deal page. Each deal shows the recent sales for the area you pick on the Deals screen.</p>
      <datalist id="areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>

      <h2>Your market notes</h2>
      <ul className="rows">
        {(notes ?? []).map((n) => (
          <li key={n.id}>
            <details style={{ flex: 1 }}>
              <summary><b>{n.title}</b> <span className="tag">{n.published ? "Showing" : "Draft"}</span> {n.area && <span className="muted">{n.area}</span>}</summary>
              <form action={saveNote}>
                <input type="hidden" name="id" value={n.id} />
                <label>Title<input name="title" defaultValue={n.title} required /></label>
                <label>Note<textarea name="body" rows={4} defaultValue={n.body} required /></label>
                <label>Only for this area (leave blank for everyone)<input name="area" defaultValue={n.area ?? ""} list="areas" /></label>
                <label className="check"><input type="checkbox" name="published" defaultChecked={n.published} /> Show to clients</label>
                <button>Save note</button>
              </form>
            </details>
            <form action={deleteNote}><input type="hidden" name="id" value={n.id} /><button className="link">Delete</button></form>
          </li>
        ))}
        <li>
          <details style={{ flex: 1 }}>
            <summary><b>New note</b></summary>
            <form action={saveNote}>
              <label>Title<input name="title" placeholder="What December looks like" required /></label>
              <label>Note<textarea name="body" rows={4} required /></label>
              <label>Only for this area (leave blank for everyone)<input name="area" list="areas" /></label>
              <label className="check"><input type="checkbox" name="published" /> Show to clients</label>
              <button>Add note</button>
            </form>
          </details>
        </li>
      </ul>

      <h2>Recent sales by area</h2>
      <div className="split">
        <div className="card">
          <form action={addSale}>
            <div className="grid2">
              <label>Area<input name="area" list="areas" placeholder="Madison" required /></label>
              <label>Street<input name="street" placeholder="Hughes Rd" /></label>
              <label>Beds<input name="beds" inputMode="decimal" /></label>
              <label>Baths<input name="baths" inputMode="decimal" /></label>
              <label>Sq ft<input name="sqft" inputMode="numeric" /></label>
              <label>Sold price<input name="sold_price" inputMode="numeric" required /></label>
              <label>Sold date<input name="sold_on" type="date" required /></label>
            </div>
            <button>Add sale</button>
          </form>
        </div>
        <div className="card">
          <form action={pasteSales}>
            <label>Area for all pasted rows<input name="area" list="areas" required /></label>
            <label>Paste rows from a spreadsheet or MLS export: Street, Beds, Baths, Sq ft, Sold price, Sold date<textarea name="rows" rows={5} placeholder={"Hughes Rd\t4\t3\t2700\t459000\t12/02/2026"} /></label>
            <button>Add pasted sales</button>
          </form>
        </div>
      </div>
      <ul className="rows">
        {(sales ?? []).map((s) => (
          <li key={s.id}>
            <span>{s.area} · {s.street ?? "Street not given"} · {[s.beds && `${s.beds} bd`, s.baths && `${s.baths} ba`, s.sqft && `${s.sqft.toLocaleString()} sf`].filter(Boolean).join(" / ")}</span>
            <b>{fmt(s.sold_price)}</b>
            <span className="muted">{s.sold_on}</span>
            <form action={deleteSale}><input type="hidden" name="id" value={s.id} /><button className="link">Delete</button></form>
          </li>
        ))}
        {!sales?.length && <li><span className="muted">No sales added yet.</span></li>}
      </ul>

      <h2>Huntsville headlines clients see</h2>
      <p className="muted">Pulled each hour from the {NEWS_SOURCE}. Clients get the headline and a link to read it there.</p>
      <ul className="rows">
        {news.map((n) => <li key={n.link}><a href={n.link} target="_blank" rel="noopener noreferrer">{n.title}</a>{n.date && <span className="muted">{new Date(n.date).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })}</span>}</li>)}
        {!news.length && <li><span className="muted">Headlines couldn&rsquo;t be loaded right now.</span></li>}
      </ul>
    </>
  );
}
