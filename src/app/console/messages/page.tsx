import { requireAgent } from "@/lib/supabase-server";
import { showCentral } from "@/lib/time";
import { cancelScheduled } from "./actions";

const prettyPhone = (p: string) => { const d = p.replace(/\D/g, "").slice(-10); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p; };
import { Drafts, type Draft } from "./drafts";

// Messages: every text in and out, newest first, with who it was and delivery status.
export default async function Messages() {
  const { sb } = await requireAgent();
  const { data: signups } = await sb.from("sms_signups").select("id,name,phone,created_at,contact_id,confirmed_at").order("created_at", { ascending: false }).limit(50);
  const { data: queued } = await sb.from("messages").select("id,body,scheduled_for,contact_id,contacts(name)").eq("status", "scheduled").order("scheduled_for");
  const { data } = await sb.from("messages").select("id,direction,body,status,created_at,contact_id,from_phone,contacts(name)").neq("status", "scheduled").order("created_at", { ascending: false }).limit(100);
  const { data: pend } = await sb.from("reply_drafts")
    .select("id,body,created_at,contact_id,contacts(name),messages!reply_drafts_message_id_fkey(body,created_at)")
    .eq("status", "pending").order("created_at", { ascending: false }).limit(30);
  const drafts: Draft[] = ((pend ?? []) as unknown as { id: string; body: string; created_at: string; contact_id: string | null; contacts: { name: string } | null; messages: { body: string | null; created_at: string } | null }[])
    .map((r) => ({ id: r.id, body: r.body, created_at: r.created_at, contact_id: r.contact_id, name: r.contacts?.name ?? null, their: r.messages?.body ?? null, theirAt: r.messages?.created_at ?? null }));
  return (
    <>
      <h1>Messages</h1>
      <h2>Replies to approve{drafts.length ? ` (${drafts.length})` : ""}</h2>
      <p className="muted">When a client texts, a reply in your tone is drafted here. Nothing goes out until you tap Approve and send. On Sundays it asks you first.</p>
      <Drafts drafts={drafts} />
      <h2>Text sign-ups</h2>
      <p className="muted">People who agreed to texts on your <a href="/text-signup">sign-up page</a>. Each person gets one text asking them to reply YES. Only that YES opts them in, so a typo or a stranger can&rsquo;t sign someone else up, and the form never undoes an earlier STOP.</p>
      <ul className="rows">{signups?.length ? signups.map((s) => (
        <li key={s.id}>
          <span>{s.contact_id ? <a href={`/console/contacts?id=${s.contact_id}`}>{s.name}</a> : s.name}</span>
          <span className="tag">{s.confirmed_at ? "Confirmed" : "Waiting for YES"}</span>
          <span className="tag">{s.contact_id ? "Matched" : "New person"}</span>
          <span>{s.phone}</span>
          <span className="muted">{new Date(s.created_at).toLocaleString("en-US", { timeZone: "America/Chicago", dateStyle: "short", timeStyle: "short" })}</span>
        </li>
      )) : <li><span className="muted">No sign-ups yet.</span></li>}</ul>
      <h2>Scheduled texts</h2>
      <p className="muted">These go out at the time shown, only if the person is still opted in. Schedule one from a contact&rsquo;s page.</p>
      <ul className="rows">{queued?.length ? queued.map((m) => (
        <li key={m.id}>
          <span>{m.contact_id ? <a href={`/console/contacts?id=${m.contact_id}`}>{(m.contacts as unknown as { name: string } | null)?.name}</a> : "Unknown"}</span>
          <span className="tag">{showCentral(m.scheduled_for)}</span>
          <span>{m.body}</span>
          <form action={cancelScheduled} className="inline"><input type="hidden" name="id" value={m.id} /><button className="link">Cancel</button></form>
        </li>
      )) : <li><span className="muted">Nothing scheduled.</span></li>}</ul>
      <h2>Texts</h2>
      <ul className="rows">{data?.map((m) => (
        <li key={m.id}>
          <span>{m.contact_id ? <a href={`/console/contacts?id=${m.contact_id}`}>{(m.contacts as unknown as { name: string } | null)?.name}</a> : `Unknown number${m.from_phone ? ` ${prettyPhone(m.from_phone)}` : ""}`}</span>
          <span className="tag">{m.direction === "in" ? "Received" : m.status ?? "Sent"}</span>
          <span>{m.body}</span>
          <span className="muted">{new Date(m.created_at).toLocaleString("en-US", { timeZone: "America/Chicago", dateStyle: "short", timeStyle: "short" })}</span>
        </li>
      ))}</ul>
    </>
  );
}
