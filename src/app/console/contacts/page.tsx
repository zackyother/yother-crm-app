import { requireAgent } from "@/lib/supabase-server";
import SendText from "./send-text";
import { textContextFor } from "@/lib/text-context";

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
      <div className="split">
        <ul className="rows">{list?.map((c) => (
          <li key={c.id}><a href={`?q=${q}&tier=${tier}&id=${c.id}`}>{c.name}</a><span className="tag">{c.tier ?? "–"}</span><span className="muted">{c.type}</span></li>
        ))}</ul>
        {open && (
          <article className="card">
            <h2>{open.name}</h2>
            <p className="muted">{[open.phone, open.email].filter(Boolean).join(" · ")}</p>
            <p>Next touch: {open.next_touch ?? "not set"}</p>
            {open.notes && <p>{open.notes}</p>}
            <SendText contactId={open.id} canText={!!open.sms_opted_in_at && !open.sms_opted_out_at} context={context} firstText={!sentBefore} />
            <h3>History</h3>
            <ul className="rows">{touches?.map((t, i) => <li key={i}><span className="muted">{t.happened_on}</span><span>{t.kind}</span><span>{t.note}</span></li>)}</ul>
          </article>
        )}
      </div>
    </>
  );
}
