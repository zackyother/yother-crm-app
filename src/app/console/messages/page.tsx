import { requireAgent } from "@/lib/supabase-server";

// Messages: every text in and out, newest first, with who it was and delivery status.
export default async function Messages() {
  const { sb } = await requireAgent();
  const { data: signups } = await sb.from("sms_signups").select("id,name,phone,created_at,contact_id,confirmed_at").order("created_at", { ascending: false }).limit(50);
  const { data } = await sb.from("messages").select("id,direction,body,status,created_at,contact_id,contacts(name)").order("created_at", { ascending: false }).limit(100);
  return (
    <>
      <h1>Messages</h1>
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
      <h2>Texts</h2>
      <ul className="rows">{data?.map((m) => (
        <li key={m.id}>
          <span>{m.contact_id ? <a href={`/console/contacts?id=${m.contact_id}`}>{(m.contacts as unknown as { name: string } | null)?.name}</a> : "Unknown number"}</span>
          <span className="tag">{m.direction === "in" ? "Received" : m.status ?? "Sent"}</span>
          <span>{m.body}</span>
          <span className="muted">{new Date(m.created_at).toLocaleString("en-US", { timeZone: "America/Chicago", dateStyle: "short", timeStyle: "short" })}</span>
        </li>
      ))}</ul>
    </>
  );
}
