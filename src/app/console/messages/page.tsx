import { requireAgent } from "@/lib/supabase-server";
import { showCentral } from "@/lib/time";
import { cancelScheduled } from "./actions";
import { Conversations, type Convo, type Msg } from "./conversations";

type Row = {
  id: string; direction: "in" | "out"; body: string | null; status: string | null; created_at: string; scheduled_for: string | null;
  contact_id: string | null; from_phone: string | null;
  contacts: { name: string; phone: string | null; sms_opted_in_at: string | null; sms_opted_out_at: string | null } | null;
};

// Messages: every text conversation, newest first, with a reply box (Zack, Dec 22). A suggested
// reply in his tone, when one is waiting, is already in the box. Below: scheduled texts, sign-ups.
export default async function Messages({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c: openKey } = await searchParams;
  const { sb } = await requireAgent();
  const [{ data: signups }, { data: queued }, { data: rows }, { data: pend }, { data: setting }] = await Promise.all([
    sb.from("sms_signups").select("id,name,phone,created_at,contact_id,confirmed_at").order("created_at", { ascending: false }).limit(50),
    sb.from("messages").select("id,body,scheduled_for,contact_id,contacts(name)").eq("status", "scheduled").gt("scheduled_for", new Date(Date.now() + 90_000).toISOString()).order("scheduled_for"),
    sb.from("messages").select("id,direction,body,status,created_at,scheduled_for,contact_id,from_phone,contacts(name,phone,sms_opted_in_at,sms_opted_out_at)")
      .neq("status", "canceled").order("created_at", { ascending: false }).limit(800),
    // Suggested replies; on a database without them this just comes back empty.
    sb.from("reply_drafts").select("id,body,contact_id,created_at").eq("status", "pending").order("created_at", { ascending: false }).limit(50),
    sb.from("meta").select("value").eq("key", "texting").maybeSingle(),
  ]);
  const replyToTexters = !!(setting?.value as { replyToTexters?: boolean } | null)?.replyToTexters;

  // One conversation per contact; texts from numbers on no contact card are grouped by number.
  const by = new Map<string, Convo & { hasIn: boolean; c: Row["contacts"] }>();
  for (const r of ((rows ?? []) as unknown as Row[]).slice().reverse()) {
    const key = r.contact_id ? `c-${r.contact_id}` : `n-${(r.from_phone ?? "").replace(/\D/g, "").slice(-10) || "none"}`;
    let cv = by.get(key);
    if (!cv) {
      cv = { key, contactId: r.contact_id, name: r.contact_id ? r.contacts?.name ?? "Contact" : "Unknown number", phone: r.contact_id ? r.contacts?.phone ?? null : r.from_phone,
        unknown: !r.contact_id, blocked: null, draft: null, msgs: [], hasIn: false, c: r.contacts };
      by.set(key, cv);
    }
    if (r.direction === "in") cv.hasIn = true;
    cv.msgs.push({ id: r.id, d: r.direction, b: r.body ?? "", s: r.status, t: r.created_at, at: r.scheduled_for } as Msg);
  }
  for (const d of pend ?? []) { const cv = by.get(`c-${d.contact_id}`); if (cv && !cv.draft) cv.draft = { id: d.id, body: d.body }; }
  // Same rule as reply_block_reason() in the database, which the send checks again.
  const convos: Convo[] = [...by.values()].map(({ hasIn, c, ...cv }) => {
    let blocked: string | null = null;
    if (c) {
      const ph = (c.phone ?? "").replace(/\D/g, "");
      if (c.sms_opted_out_at) blocked = "They texted STOP, so texts to them are off until they text START.";
      else if (!/^1?\d{10}$/.test(ph)) blocked = "There's no mobile number on their contact card.";
      else if (!c.sms_opted_in_at && !(replyToTexters && hasIn)) blocked = "They haven't signed up for texts yet.";
    }
    return { ...cv, blocked };
  }).sort((a, b) => (b.msgs.at(-1)?.t ?? "").localeCompare(a.msgs.at(-1)?.t ?? ""));

  return (
    <>
      <h1>Messages</h1>
      <Conversations convos={convos} initial={openKey && by.has(openKey) ? openKey : null} />
      <h2>Scheduled texts</h2>
      <p className="muted">These go out at the time shown, only if the person can still get texts. Schedule one from a contact&rsquo;s page.</p>
      <ul className="rows">{queued?.length ? queued.map((m) => (
        <li key={m.id}>
          <span>{m.contact_id ? <a href={`/console/contacts?id=${m.contact_id}`}>{(m.contacts as unknown as { name: string } | null)?.name}</a> : "Unknown"}</span>
          <span className="tag">{showCentral(m.scheduled_for)}</span>
          <span>{m.body}</span>
          <form action={cancelScheduled} className="inline"><input type="hidden" name="id" value={m.id} /><button className="link">Cancel</button></form>
        </li>
      )) : <li><span className="muted">Nothing scheduled.</span></li>}</ul>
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
    </>
  );
}
