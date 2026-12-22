"use client";
import { useState, useTransition } from "react";
import { approveDraft, dismissDraft } from "./actions";

export type Draft = { id: string; body: string; created_at: string; contact_id: string | null; name: string | null; their: string | null; theirAt: string | null };

const when = (iso: string | null) => iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/Chicago", dateStyle: "short", timeStyle: "short" }) : "";

// One suggested reply: the client's text, the draft (editable), and Approve and send / Dismiss.
function DraftCard({ d }: { d: Draft }) {
  const [text, setText] = useState(d.body);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, start] = useTransition();

  const send = (sundayOk = false) => start(async () => {
    setMsg(null);
    const r = await approveDraft(d.id, text, sundayOk);
    if (r.sunday) {
      if (window.confirm("It's Sunday. You usually don't reach out to clients on Sundays. Send this reply anyway?")) send(true);
      else setMsg("Not sent. It will wait here for you.");
      return;
    }
    if (r.error) { setMsg(r.error); return; }
    setDone(true);
    setMsg(r.test ? "Saved as a test text. The test site never sends real texts." : "Sent.");
  });

  if (done) return <li className="dr-card dr-done"><b>{d.name ?? "Client"}</b><span>{msg}</span></li>;
  return (
    <li className="dr-card">
      <div className="dr-head">
        {d.contact_id ? <a href={`/console/contacts?id=${d.contact_id}`}><b>{d.name ?? "Client"}</b></a> : <b>{d.name ?? "Client"}</b>}
        <span className="muted">{when(d.theirAt)}</span>
      </div>
      <p className="dr-their">{d.their}</p>
      <span className="dr-label">Suggested reply</span>
      {editing
        ? <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={640} aria-label="Edit the reply" />
        : <p className="dr-body">{text}</p>}
      <div className="dr-actions">
        <button type="button" onClick={() => send()} disabled={busy || !text.trim()}>{busy ? "Sending…" : "Approve and send"}</button>
        <button type="button" className="secondary" onClick={() => setEditing(!editing)} disabled={busy}>{editing ? "Done editing" : "Edit"}</button>
        <button type="button" className="link" onClick={() => start(() => dismissDraft(d.id))} disabled={busy}>Dismiss</button>
      </div>
      {msg && <p className="dr-msg" role="status">{msg}</p>}
    </li>
  );
}

export function Drafts({ drafts }: { drafts: Draft[] }) {
  if (!drafts.length) return <ul className="rows"><li><span className="muted">No replies waiting. When a client texts, a suggested reply shows up here for you to approve.</span></li></ul>;
  return <ul className="dr-list">{drafts.map((d) => <DraftCard key={d.id} d={d} />)}</ul>;
}
