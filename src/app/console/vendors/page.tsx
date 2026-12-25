import { requireAgent } from "@/lib/supabase-server";
import { everyRow } from "@/lib/every-row";
import { guessCategory, VENDOR_CATEGORIES } from "@/lib/vendors";
import { removeVendor, saveVendor, setVendorActive } from "./actions";

type Row = { id: string; contact_id: string; category: string; blurb: string | null; active: boolean; contacts: { name: string; company: string | null; phone: string | null; email: string | null } | null };
type Candidate = { id: string; name: string; company: string | null; type: string | null; phone: string | null; email: string | null };
type Tap = { vendor_id: string; action: string; at: string };

// Vendors: who Zack recommends to clients, and who clients actually reach out to.
export default async function VendorsPage() {
  const { sb } = await requireAgent();
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  const [{ data: vendors }, taps, candidates] = await Promise.all([
    sb.from("recommended_vendors").select("id, contact_id, category, blurb, active, contacts(name, company, phone, email)").order("category").order("sort"),
    everyRow<Tap>(() => sb.from("vendor_taps").select("vendor_id, action, at").gte("at", since).order("at", { ascending: false }).order("id")),
    everyRow<Candidate>(() => sb.from("contacts").select("id, name, company, type, phone, email").in("type", ["Lender", "Title / Attorney", "Business"]).order("type").order("name").order("id")),
  ]);
  const rows = (vendors ?? []) as unknown as Row[];
  const on = new Set(rows.map((r) => r.contact_id));
  const tapsFor = (id: string) => taps.filter((t) => t.vendor_id === id);
  const left = candidates.filter((c) => !on.has(c.id));

  return (
    <>
      <h1>Vendors</h1>
      <p className="muted">People you recommend show on every client&rsquo;s page under &ldquo;People Zack trusts&rdquo;, with call, text and email buttons. Add one to a deal (on Deals) to show them first as &ldquo;On your deal&rdquo;. Taps from the last 90 days are counted here; your own taps aren&rsquo;t.</p>

      <h2>Recommended ({rows.filter((r) => r.active).length} showing)</h2>
      {!rows.length && <p className="muted">No one yet. Pick from the list below or from any contact&rsquo;s card.</p>}
      <ul className="rows">
        {rows.map((r) => {
          const t = tapsFor(r.id);
          return (
            <li key={r.id} className="vendor-row">
              <div>
                <a href={`/console/contacts?id=${r.contact_id}`}><b>{r.contacts?.name}</b></a>{r.contacts?.company ? <span className="muted"> · {r.contacts.company}</span> : null}
                <div className="muted">{r.category}{r.blurb ? ` · “${r.blurb}”` : " · no blurb yet"}{!r.contacts?.phone && !r.contacts?.email ? " · no phone or email, so no buttons" : ""}</div>
              </div>
              <span className="tag" title="Client taps, last 90 days">{t.length} tap{t.length === 1 ? "" : "s"}{t.length ? ` · last ${new Date(t[0].at).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })}` : ""}</span>
              <form action={setVendorActive}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="active" value={r.active ? "off" : "on"} /><button className="link">{r.active ? "Hide" : "Show"}</button></form>
              <form action={removeVendor}><input type="hidden" name="contact_id" value={r.contact_id} /><button className="link">Remove</button></form>
            </li>
          );
        })}
      </ul>

      <h2>From your contacts</h2>
      <p className="muted">Lenders, title and attorney contacts and businesses you haven&rsquo;t recommended yet. Nothing shows to clients until you add it.</p>
      <ul className="rows">
        {left.map((c) => (
          <li key={c.id}>
            <form action={saveVendor} className="inline">
              <input type="hidden" name="contact_id" value={c.id} />
              <span style={{ minWidth: "12rem" }}><a href={`/console/contacts?id=${c.id}`}>{c.name}</a>{c.company ? <span className="muted"> · {c.company}</span> : null}{!c.phone && !c.email ? <span className="muted"> · no phone/email</span> : null}</span>
              <select name="category" defaultValue={guessCategory(c.type)}>{VENDOR_CATEGORIES.map((k) => <option key={k}>{k}</option>)}</select>
              <input name="blurb" maxLength={160} placeholder="Why you recommend them (one line)" />
              <button className="link">Recommend</button>
            </form>
          </li>
        ))}
      </ul>
    </>
  );
}
