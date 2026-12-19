import { guessCategory, VENDOR_CATEGORIES } from "@/lib/vendors";
import { removeVendor, saveVendor } from "../vendors/actions";

// On a contact's card: recommend them to clients (shows under "People Zack trusts").
export function VendorForm({ contact, vendor }: { contact: { id: string; type: string | null }; vendor: { category: string; blurb: string | null; active: boolean } | null }) {
  return (
    <details className="card side" open={!!vendor}>
      <summary><b>Recommend to clients</b> {vendor ? <span className="tag">{vendor.active ? `Showing as ${vendor.category}` : "Hidden"}</span> : <span className="muted">not recommended</span>}</summary>
      <form action={saveVendor}>
        <input type="hidden" name="contact_id" value={contact.id} />
        <div className="grid2">
          <label>Kind<select name="category" defaultValue={vendor?.category ?? guessCategory(contact.type)}>{VENDOR_CATEGORIES.map((k) => <option key={k}>{k}</option>)}</select></label>
          <label>Why you recommend them (one line)<input name="blurb" maxLength={160} defaultValue={vendor?.blurb ?? ""} placeholder="e.g. Thorough, report in 24 hours" /></label>
        </div>
        {vendor && !vendor.active && <input type="hidden" name="active" value="off" />}
        <div className="inline-actions"><button>{vendor ? "Save" : "Recommend"}</button></div>
      </form>
      {vendor && <form action={removeVendor}><input type="hidden" name="contact_id" value={contact.id} /><button className="link">Stop recommending</button></form>}
      <p className="muted">Clients see their name, company, phone and email with call, text and email buttons.</p>
    </details>
  );
}
