import { requireAgent } from "@/lib/supabase-server";

// Messages: every text in and out, newest first, with who it was and delivery status.
export default async function Messages() {
  const { sb } = await requireAgent();
  const { data } = await sb.from("messages").select("id,direction,body,status,created_at,contact_id,contacts(name)").order("created_at", { ascending: false }).limit(100);
  return (
    <>
      <h1>Messages</h1>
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
