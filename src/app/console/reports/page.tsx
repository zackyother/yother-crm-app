import { requireAgent } from "@/lib/supabase-server";
import { centralToday } from "@/lib/time";
import { markReportSent } from "./actions";
import CopyButton from "./copy-button";

const daysAgo = (n: number) => {
  const d = new Date(`${centralToday()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

// Reports: how your sphere is doing, plus the weekly buyer reports waiting to go out.
export default async function Reports() {
  const { sb } = await requireAgent();
  const today = centralToday();
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const head = { count: "exact" as const, head: true };

  const [contacts, due, optedIn, touches7, touches30, active, closedYtd, tiers, drafts, sent] = await Promise.all([
    count(sb.from("contacts").select("id", head)),
    count(sb.from("contacts").select("id", head).lte("next_touch", today)),
    count(sb.from("contacts").select("id", head).not("sms_opted_in_at", "is", null).is("sms_opted_out_at", null)),
    count(sb.from("touches").select("id", head).gte("happened_on", daysAgo(7))),
    count(sb.from("touches").select("id", head).gte("happened_on", daysAgo(30))),
    count(sb.from("deals").select("id", head).eq("status", "active")),
    count(sb.from("deals").select("id", head).eq("status", "closed").gte("closing_on", yearStart)),
    sb.from("contacts").select("tier").not("tier", "is", null).then((r) => r.data ?? []),
    sb.from("contacts").select("id,name,report_draft").not("report_draft", "is", null).order("name").then((r) => r.data ?? []),
    sb.from("reports").select("id,sent_on,body,contacts(name)").order("sent_on", { ascending: false }).limit(20).then((r) => r.data ?? []),
  ]);

  const byTier = tiers.reduce<Record<string, number>>((acc, c) => { acc[c.tier as string] = (acc[c.tier as string] ?? 0) + 1; return acc; }, {});

  return (
    <>
      <h1>Reports</h1>
      <div className="tiles">
        <div><b>{contacts}</b><span>Contacts</span></div>
        <div><b>{due}</b><span>Due for a touch</span></div>
        <div><b>{touches7}</b><span>Touches, last 7 days</span></div>
        <div><b>{touches30}</b><span>Touches, last 30 days</span></div>
        <div><b>{active}</b><span>Active deals</span></div>
        <div><b>{closedYtd}</b><span>Closed this year</span></div>
        <div><b>{optedIn}</b><span>Agreed to texts</span></div>
      </div>

      <h2>Contacts by tier</h2>
      <ul className="rows">{["A", "B", "C", "P", "L"].map((t) => (
        <li key={t}><a href={`/console/contacts?tier=${t}`}>Tier {t}</a><span>{byTier[t] ?? 0}</span></li>
      ))}</ul>

      <h2>Buyer reports to send <span className="muted">· {drafts.length}</span></h2>
      <p className="muted">Drafts from your weekly buyer reports. Copy one, send it yourself, then mark it sent so it moves to the history below.</p>
      {drafts.length === 0 && <p className="muted">Nothing waiting.</p>}
      {drafts.map((c) => {
        const draft = (c.report_draft ?? {}) as { text?: string; d?: string };
        return (
          <div key={c.id} className="card report">
            <p><a href={`/console/contacts?id=${c.id}`}><b>{c.name}</b></a> {draft.d && <span className="muted">· drafted {draft.d}</span>}</p>
            <pre>{draft.text}</pre>
            <div className="inline-actions">
              <CopyButton text={draft.text ?? ""} />
              <form action={markReportSent}>
                <input type="hidden" name="contact_id" value={c.id} />
                <input type="hidden" name="body" value={draft.text ?? ""} />
                <button className="link">Mark sent</button>
              </form>
            </div>
          </div>
        );
      })}

      <h2>Sent reports</h2>
      <ul className="rows">{sent.length ? sent.map((r) => (
        <li key={r.id}><span>{(r.contacts as unknown as { name: string } | null)?.name ?? "Listing report"}</span><span className="muted">{r.sent_on}</span><span className="muted">{r.body.slice(0, 80)}</span></li>
      )) : <li><span className="muted">None marked sent yet.</span></li>}</ul>
    </>
  );
}
