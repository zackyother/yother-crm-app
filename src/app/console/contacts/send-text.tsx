"use client";
import { useMemo, useState } from "react";
import { fromCentral } from "@/lib/time";
import { plainText, segmentInfo, STOP_FOOTER, TEMPLATES, type TemplateContext } from "@/lib/sms";

// Text composer: start from a template (filled from the client's deal), see how many text
// parts it will cost, then send now or schedule. Nothing goes out without the confirm.
export default function SendText({ contactId, canText, context, firstText }: {
  contactId: string; canText: boolean; context?: TemplateContext; firstText?: boolean;
}) {
  const [body, setBody] = useState("");
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const templates = TEMPLATES.filter((t) => !t.forKind || !context?.kind || t.forKind === context.kind);

  const finalBody = useMemo(() => {
    const b = plainText(body).trim();
    return firstText && b && !/\bSTOP\b/.test(b) ? `${b}\n${STOP_FOOTER}` : b;
  }, [body, firstText]);
  const info = segmentInfo(finalBody);
  const fancy = plainText(body) !== body;
  const blanks = /\[[^\]]+\]/.test(body);

  if (!canText) return <p className="muted">Not opted in to texts yet. They can sign up at /text-signup or reply YES to a sign-up text.</p>;

  async function send() {
    const scheduledFor = later ? fromCentral(when) : null;
    if (later && !scheduledFor) { setNote("Pick a day and time."); return; }
    if (blanks && !confirm("This text still has a [blank] to fill in. Send anyway?")) return;
    if (!confirm(`${later ? `Schedule this text for ${when.replace("T", " at ")}?` : "Send this text now?"}\n\n${finalBody}`)) return;
    setBusy(true);
    const r = await fetch("/api/texts/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contactId, body, scheduledFor }) });
    const j = await r.json();
    setBusy(false);
    setNote(!r.ok ? j.error ?? "Didn't send." : j.scheduled ? "Scheduled. You can cancel it on Messages." : j.test ? "Saved as a test. Nothing was sent." : "Sent.");
    if (r.ok) { setBody(""); setWhen(""); }
  }

  return (
    <div className="send">
      {context && (
        <div className="tpl" aria-label="Start from a template">
          {templates.map((t) => (
            <button key={t.key} type="button" className="chip" onClick={() => setBody(t.build(context))}>{t.label}</button>
          ))}
        </div>
      )}
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} placeholder="Write a text, or start from a template above" />
      {!!body && (
        <div className="counter">
          <span className={info.segments > 1 ? "warn-text" : "muted"}>
            {info.segments === 1 ? "1 text" : `${info.segments} text parts`} · {info.length}/{info.perSegment * info.segments} characters
            {info.encoding === "unicode" && " · has an emoji or special character, which shortens each part to 70"}
          </span>
          {fancy && <span className="muted"> · Curly quotes and long dashes will be sent as plain ones.</span>}
          {firstText && <span className="muted"> · First text to this person, so &ldquo;{STOP_FOOTER}&rdquo; is added at the end.</span>}
        </div>
      )}
      <label className="check"><input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} /> Send later</label>
      {later && <label>Send at (Central time)<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>}
      <button disabled={busy || !body.trim() || (later && !when)} onClick={send}>{busy ? "Sending…" : later ? "Schedule text" : "Send text"}</button>
      {note && <span className="muted" role="status"> {note}</span>}
    </div>
  );
}
