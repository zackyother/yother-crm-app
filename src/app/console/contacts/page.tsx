import { requireAgent } from "@/lib/supabase-server";
import SendText from "./send-text";
import { textContextFor } from "@/lib/text-context";
import { saveHousehold } from "../connect-actions";
import { everyRow } from "@/lib/every-row";
import { VendorForm } from "./vendor-form";

const PAGE = 200;

// Contacts: filterable list (search, tier, type) without button clutter; one card open at a time.
export default async function Contacts({ searchParams }: { searchParams: Promise<{ q?: string; tier?: string; id?: string; page?: string }> }) {
  const { q = "", tier = "", id, page: rawPage } = await searchParams;
  const { sb } = await requireAgent();
  const page = Math.max(1, Math.floor(Number(rawPage)) || 1);
  let query = sb.from("contacts").select("id,name,tier,type,phone,email,next_touch,sms_opted_in_at,sms_opted_out_at", { count: "exact" }).order("name").order("id").range((page - 1) * PAGE, page * PAGE - 1);
  if (q) query = query.ilike("name", `%${q}%`);
  if (tier) query = query.eq("tier", tier);
  const [{ data: list, count }, card, { data: touches }, { count: sentBefore }, vendorRow, allHouseholds] = await Promise.all([
    query,
    id ? sb.from("contacts").select("*").eq("id", id).maybeSingle() : null,
    id ? sb.from("touches").select("happened_on,kind,note").eq("contact_id", id).order("happened_on", { ascending: false }).limit(10) : { data: null },
    id ? sb.from("messages").select("id", { count: "exact", head: true }).eq("contact_id", id).eq("direction", "out") : { count: 0 },
    id ? sb.from("recommended_vendors").select("category, blurb, active").eq("contact_id", id).maybeSingle() : null,
    id ? everyRow<{ id: string; name: string; household: string | null }>(() => sb.from("contacts").select("id,name,household").not("household", "is", null).order("name").order("id")) : [],
  ]);
  const open = card?.data ?? null, vendor = vendorRow?.data ?? null;
  const context = open ? await textContextFor(sb, open) : undefined;
  const household = open?.household?.trim() || "";
  const mates = household ? allHouseholds.filter((h) => h.id !== open?.id && h.household?.trim().toLowerCase() === household.toLowerCase()) : [];
  const householdNames = [...new Set(allHouseholds.map((h) => h.household?.trim()).filter((h): h is string => !!h))].sort();
  const total = count ?? 0, pages = Math.max(1, Math.ceil(total / PAGE));
  // Links keep the search and the page he's on.
  const to = (more: Record<string, string | number>) => `?${new URLSearchParams({ q, tier, ...(page > 1 ? { page: String(page) } : {}), ...Object.fromEntries(Object.entries(more).map(([k, v]) => [k, String(v)])) })}`;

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
      <p className="muted">{total.toLocaleString("en-US")} {total === 1 ? "contact" : "contacts"}{q || tier ? " found" : ""}</p>
      <div className={open ? "split has-open" : "split"}>
        <ul className="rows contact-list">{list?.map((c) => (
          <li key={c.id} className={c.id === open?.id ? "on" : undefined}><a className="row-link" href={to({ id: c.id })} aria-current={c.id === open?.id ? "true" : undefined}><span className="row-name">{c.name}</span><span className="tag">{c.tier ?? "–"}</span><span className="muted">{c.type}</span></a></li>
        ))}
          {!list?.length && <li><span className="muted">{total ? "Nothing on this page." : "No one matches that."}</span></li>}
          {pages > 1 && (
            <li className="pager">
              {page > 1 ? <a href={to({ page: page - 1 })}>&larr; Back</a> : <span />}
              <span className="muted">{((page - 1) * PAGE + 1).toLocaleString("en-US")} to {Math.min(total, page * PAGE).toLocaleString("en-US")} of {total.toLocaleString("en-US")}</span>
              {page < pages ? <a href={to({ page: page + 1 })}>Next &rarr;</a> : <span />}
            </li>
          )}</ul>
        {open && (
          <article className="card contact-card" id="contact">
            <a className="back-link" href={to({})}>&larr; All contacts</a>
            <h2>{open.name}</h2>
            <p className="muted">{[open.phone, open.email].filter(Boolean).join(" · ")}</p>
            <p>Next touch: {open.next_touch ?? "not set"}</p>
            <form action={saveHousehold} className="inline household">
              <input type="hidden" name="id" value={open.id} />
              <label className="mini">Household<input name="household" defaultValue={household} list="households" placeholder="e.g. Talley" /></label>
              <datalist id="households">{householdNames.map((h) => <option key={h} value={h} />)}</datalist>
              <button className="link">Save</button>
            </form>
            {mates.length > 0 && <p className="muted">Same household: {mates.map((m, i) => <span key={m.id}>{i ? ", " : ""}<a href={to({ id: m.id })}>{m.name}</a></span>)}. Adding one of them to a deal offers to add the rest.</p>}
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
