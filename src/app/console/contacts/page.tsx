import { requireAgent } from "@/lib/supabase-server";
import SendText from "./send-text";
import { textContextFor } from "@/lib/text-context";
import { saveHousehold } from "../connect-actions";
import { VendorForm } from "./vendor-form";

// Contacts: filterable list (search, tier, type) without button clutter; one card open at a time.
export default async function Contacts({ searchParams }: { searchParams: Promise<{ q?: string; tier?: string; id?: string }> }) {
  const { q = "", tier = "", id } = await searchParams;
  const { sb } = await requireAgent();
  let query = sb.from("contacts").select("id,name,tier,type,phone,email,next_touch,sms_opted_in_at,sms_opted_out_at").order("name").limit(200);
  if (q) query = query.ilike("name", `%${q}%`);
  if (tier) query = query.eq("tier", tier);
  const { data: list } = await query;
  const open = id ? (await sb.from("contacts").select("*").eq("id", id).single()).data : null;
  const context = open ? await textContextFor(sb, open) : undefined;
  const { count: sentBefore } = open ? await sb.from("messages").select("id", { count: "exact", head: true }).eq("contact_id", open.id).eq("direction", "out") : { count: 0 };
  const household = open?.household?.trim() || "";
  const [{ data: mates }, { data: allHouseholds }] = open ? await Promise.all([
    household ? sb.from("contacts").select("id,name").ilike("household", household.replace(/[\\%_]/g, (m: string) => `\\${m}`)).neq("id", open.id) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    sb.from("contacts").select("household").not("household", "is", null).limit(2000),
  ]) : [{ data: [] as { id: string; name: string }[] }, { data: [] as { household: string | null }[] }];
  const householdNames = [...new Set((allHouseholds ?? []).map((h) => h.household?.trim()).filter((h): h is string => !!h))].sort();
  const vendor = open ? (await sb.from("recommended_vendors").select("category, blurb, active").eq("contact_id", open.id).maybeSingle()).data : null;
  const touches = id ? (await sb.from("touches").select("happened_on,kind,note").eq("contact_id", id).order("happened_on", { ascending: false }).limit(10)).data : null;

  return (
    <>
      <h1>Contacts</h1>
      <form className="filters">
        <input name="q" defaultValue={q} placeholder="Search names" />
        <select name="tier" defaultValue={tier}>
          <option value="">All tiers</option>{["A","B","C","P","L"].map((t) => <option key={t}>{t}</option>)}
        </select>
        <button>Filter</button>
      </form>
      <div className={open ? "split has-open" : "split"}>
        <ul className="rows contact-list">{list?.map((c) => (
          <li key={c.id} className={c.id === open?.id ? "on" : undefined}><a className="row-link" href={`?q=${encodeURIComponent(q)}&tier=${tier}&id=${c.id}`} aria-current={c.id === open?.id ? "true" : undefined}><span className="row-name">{c.name}</span><span className="tag">{c.tier ?? "–"}</span><span className="muted">{c.type}</span></a></li>
        ))}</ul>
        {open && (
          <article className="card contact-card" id="contact">
            <a className="back-link" href={`?q=${encodeURIComponent(q)}&tier=${tier}`}>&larr; All contacts</a>
            <h2>{open.name}</h2>
            <p className="muted">{[open.phone, open.email].filter(Boolean).join(" · ")}</p>
            <p>Next touch: {open.next_touch ?? "not set"}</p>
            <form action={saveHousehold} className="inline household">
              <input type="hidden" name="id" value={open.id} />
              <label className="mini">Household<input name="household" defaultValue={household} list="households" placeholder="e.g. Talley" /></label>
              <datalist id="households">{householdNames.map((h) => <option key={h} value={h} />)}</datalist>
              <button className="link">Save</button>
            </form>
            {!!mates?.length && <p className="muted">Same household: {mates.map((m, i) => <span key={m.id}>{i ? ", " : ""}<a href={`?q=${q}&tier=${tier}&id=${m.id}`}>{m.name}</a></span>)}. Adding one of them to a deal offers to add the rest.</p>}
            {open.notes && <p>{open.notes}</p>}
            <VendorForm contact={open} vendor={vendor} />
            <SendText contactId={open.id} canText={!!open.sms_opted_in_at && !open.sms_opted_out_at} context={context} firstText={!sentBefore} />
            <h3>History</h3>
            <ul className="rows">{touches?.map((t, i) => <li key={i}><span className="muted">{t.happened_on}</span><span>{t.kind}</span><span>{t.note}</span></li>)}</ul>
          </article>
        )}
      </div>
    </>
  );
}
