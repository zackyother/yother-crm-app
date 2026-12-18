"use client";
import { useState } from "react";

export default function SendText({ contactId, canText }: { contactId: string; canText: boolean }) {
  const [body, setBody] = useState("");
  const [note, setNote] = useState("");
  if (!canText) return <p className="muted">Not opted in to texts yet.</p>;
  async function send() {
    if (!confirm("Send this text now?")) return;
    const r = await fetch("/api/texts/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contactId, body }) });
    const j = await r.json();
    setNote(r.ok ? "Sent." : j.error ?? "Didn't send.");
    if (r.ok) setBody("");
  }
  return (
    <div className="send">
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} placeholder="Write a text" />
      <button disabled={!body.trim()} onClick={send}>Send text</button>
      {note && <span className="muted">{note}</span>}
    </div>
  );
}
