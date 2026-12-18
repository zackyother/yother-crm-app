"use client";
import { useState } from "react";
import { fromCentral } from "@/lib/time";

export default function SendText({ contactId, canText }: { contactId: string; canText: boolean }) {
  const [body, setBody] = useState("");
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState("");
  const [note, setNote] = useState("");
  if (!canText) return <p className="muted">Not opted in to texts yet.</p>;
  async function send() {
    const scheduledFor = later ? fromCentral(when) : null;
    if (later && !scheduledFor) { setNote("Pick a day and time."); return; }
    if (!confirm(later ? `Schedule this text for ${when.replace("T", " at ")}?` : "Send this text now?")) return;
    const r = await fetch("/api/texts/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contactId, body, scheduledFor }) });
    const j = await r.json();
    setNote(!r.ok ? j.error ?? "Didn't send." : j.scheduled ? "Scheduled. You can cancel it on Messages." : j.test ? "Saved as a test. Nothing was sent." : "Sent.");
    if (r.ok) { setBody(""); setWhen(""); }
  }
  return (
    <div className="send">
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} placeholder="Write a text" />
      <label className="check"><input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} /> Send later</label>
      {later && <label>Send at (Central time)<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>}
      <button disabled={!body.trim() || (later && !when)} onClick={send}>{later ? "Schedule text" : "Send text"}</button>
      {note && <span className="muted">{note}</span>}
    </div>
  );
}
