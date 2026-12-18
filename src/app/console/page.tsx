import Link from "next/link";
import { requireAgent } from "@/lib/supabase-server";
import { centralToday } from "@/lib/time";

// Today: who's due for a touch, open deals, and new texts. Mirrors the Claude CRM's Today tab.
export default async function Today() {
  const { sb } = await requireAgent();
  const today = centralToday();
  const [{ data: due }, { data: deals }, { data: inbox }] = await Promise.all([
    sb.from("contacts").select("id,name,tier,next_touch,phone").lte("next_touch", today).order("next_touch").limit(25),
    sb.from("deals").select("id,address,stage,next_deadline_label,next_deadline_at").eq("status", "active").order("next_deadline_at"),
    sb.from("messages").select("id,body,created_at,contacts(name)").eq("direction", "in").order("created_at", { ascending: false }).limit(10),
  ]);
  const when = new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "America/Chicago" });
  return (
    <>
      <p className="muted">{when}</p>
      <h1>Good morning, Zack</h1>
      <div className="tiles">
        <div><b>{due?.length ?? 0}</b><span>Due for a touch</span></div>
        <div><b>{deals?.length ?? 0}</b><span>Active deals</span></div>
        <div><b>{inbox?.length ?? 0}</b><span>New texts</span></div>
      </div>
      <h2>Stay in touch today</h2>
      <ul className="rows">{due?.map((c) => (
        <li key={c.id}><Link href={`/console/contacts?id=${c.id}`}>{c.name}</Link><span className="tag">{c.tier ?? "–"}</span><span className="muted">{c.next_touch}</span></li>
      ))}</ul>
      <h2>Deals</h2>
      <ul className="rows">{deals?.map((d) => (
        <li key={d.id}><span>{d.address}</span><span className="tag">Step {d.stage} of 6</span><span className="muted">{d.next_deadline_label}</span></li>
      ))}</ul>
      <h2>Latest texts</h2>
      <ul className="rows">{inbox?.map((m) => (
        <li key={m.id}><span>{(m.contacts as unknown as { name: string } | null)?.name ?? "Unknown number"}</span><span>{m.body}</span></li>
      ))}</ul>
    </>
  );
}
