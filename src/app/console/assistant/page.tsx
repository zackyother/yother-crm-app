import { MODELS } from "@/lib/assistant/model";
import { DEFAULTS, hasKey, loadSettings, practiceMode } from "@/lib/assistant/settings";
import { requireAgent } from "@/lib/supabase-server";
import { centralToday, fromCentral } from "@/lib/time";
import { saveAssistant } from "./actions";

// The page assistant from the agent's side: on or off, what it may read, its limits, and how much
// it's used. Counts and cost only; what clients type is never saved.
export default async function AssistantPage() {
  const { sb } = await requireAgent();
  const s = await loadSettings(sb);
  if (!s) return (<><h1>Page assistant</h1><p className="muted">{hasKey() ? "Not set up on this site yet." : "Not connected on this site yet. It needs an AI key in the site’s settings."}</p></>);
  const from = fromCentral(`${centralToday().slice(0, 7)}-01T00:00`)!;
  const { data } = await sb.from("assistant_usage").select("contact_id,cost_usd,flags,tools,contacts(name)").gte("at", from).order("at", { ascending: false }).limit(5000);
  const rows = (data ?? []) as unknown as { contact_id: string | null; cost_usd: number; flags: string[]; tools: string[]; contacts: { name: string } | null }[];
  const cost = rows.reduce((n, r) => n + Number(r.cost_usd), 0);
  const people = new Map<string, { name: string; n: number; cost: number }>();
  for (const r of rows) { const k = r.contact_id ?? "you"; const p = people.get(k) ?? { name: r.contacts?.name ?? "You", n: 0, cost: 0 }; p.n++; p.cost += Number(r.cost_usd); people.set(k, p); }
  const checks = rows.filter((r) => r.flags.some((f) => ["area", "address", "quote"].includes(f))).length;
  const usd = (v: number) => `$${v.toFixed(2)}`;
  return (
    <>
      <h1>Page assistant</h1>
      <p className="muted">{practiceMode() ? "Practice replies only. The real AI isn’t connected on this test site yet." : s.enabled ? "On for clients." : "Off. Clients don’t see it."}</p>
      <div className="tiles">
        <div><b>{rows.length}</b><span>Messages this month</span></div>
        <div><b>{people.size}</b><span>People using it</span></div>
        <div><b>{usd(cost)}</b><span>Estimated cost, of {usd(s.monthly_cost_usd)}</span></div>
      </div>
      {checks > 0 && <p className="card">{checks} {checks === 1 ? "reply was" : "replies were"} changed by a safety check this month (area talk, an address not in the search, or a quote that didn’t match the paper).</p>}
      <form action={saveAssistant} className="card">
        <label className="check"><input type="checkbox" name="enabled" defaultChecked={s.enabled} /> On for clients</label>
        <label className="check"><input type="checkbox" name="read_documents" defaultChecked={s.read_documents} /> Read inside shared documents (their text goes to the AI service, private numbers removed)</label>
        <label className="check"><input type="checkbox" name="share_listings" defaultChecked={s.share_listings} /> Use details of {s.mls_name} listings (turn on only after {s.mls_name} says it’s allowed)</label>
        <label>AI model<select name="model" defaultValue={s.model}>{MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
        <label>Messages a day for each client<input name="per_client_daily" type="number" min={1} max={500} defaultValue={s.per_client_daily} /></label>
        <label>Stop for the month at (US dollars)<input name="monthly_cost_usd" type="number" min={0} max={2000} step="1" defaultValue={s.monthly_cost_usd} /></label>
        <label>How it sounds<textarea name="tone" rows={3} maxLength={600} defaultValue={s.tone} /></label>
        <label>What it says when a question is yours<textarea name="hand_off" rows={2} maxLength={300} defaultValue={s.hand_off} /></label>
        <label>The line everyone gets about schools, safety and neighbors<textarea name="area_note" rows={4} maxLength={600} defaultValue={s.area_note} /></label>
        <p className="muted">Clear a box to go back to the starting words. {"{agent}"} becomes {s.agent_first}. Default limit: {DEFAULTS.per_client_daily} messages a day.</p>
        <button>Save</button>
      </form>
      {people.size > 0 && (<>
        <h2>Who’s using it</h2>
        <ul className="rows">{[...people.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 50).map(([k, p]) => <li key={k}><span>{p.name}</span><span className="muted">{p.n} {p.n === 1 ? "message" : "messages"} · {usd(p.cost)}</span></li>)}</ul>
      </>)}
    </>
  );
}
