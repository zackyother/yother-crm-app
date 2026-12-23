"use client";
import { useState } from "react";
import { tellZack } from "./plan-actions";

const CHOICES: { key: string; label: string }[] = [
  { key: "sell", label: "Selling" },
  { key: "buy", label: "Buying" },
  { key: "both", label: "Both" },
  { key: "curious", label: "Just curious" },
];

// "What are you thinking about?" on the plan card. One tap and an optional note, then it lands
// on Zack's Today list. In "View as client" it shows but sends nothing.
export function PlanPicker({ start, readOnly }: { start: string | null; readOnly?: boolean }) {
  const [pick, setPick] = useState<string | null>(start === "both" || start === "buy" || start === "sell" ? start : null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [err, setErr] = useState("");
  if (state === "sent") {
    return <p className="pl-sent" role="status"><b>Sent to Zack.</b> He&rsquo;ll be in touch soon. You can text him anytime too.</p>;
  }
  async function send() {
    if (!pick || readOnly) return;
    setState("busy"); setErr("");
    const out = await tellZack(pick, note).catch(() => ({ error: "That didn't go through. Text Zack at 256-783-5077." }));
    if ("error" in out) { setErr(out.error); setState("idle"); return; }
    setState("sent");
  }
  return (
    <div className="pl-pick">
      <span className="pl-q" id="pl-q">What are you thinking about?</span>
      <div className="pl-chips" role="radiogroup" aria-labelledby="pl-q">
        {CHOICES.map((c) => (
          <button key={c.key} type="button" role="radio" aria-checked={pick === c.key} className={pick === c.key ? "on" : ""} onClick={() => setPick(c.key)}>{c.label}</button>
        ))}
      </div>
      {pick && (
        <textarea className="pl-note" rows={2} maxLength={800} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder={pick === "curious" ? "Anything you're wondering about? (optional)" : "When, where, anything Zack should know (optional)"} aria-label="Note for Zack" />
      )}
      <button type="button" className="pl-send" disabled={!pick || state === "busy" || readOnly} onClick={send}>
        {readOnly ? "Read only in View as client" : state === "busy" ? "Sending..." : "Send to Zack"}
      </button>
      {err && <span className="pl-err" role="alert">{err}</span>}
    </div>
  );
}

// "What's my home worth?": asks Zack for a real market analysis. No number is guessed here.
export function ValueAsk({ readOnly }: { readOnly?: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [err, setErr] = useState("");
  if (state === "sent") return <p className="pl-sent" role="status"><b>Got it.</b> Zack will look at recent sales near you and get back to you with a real number.</p>;
  async function send() {
    if (readOnly) return;
    setState("busy"); setErr("");
    const out = await tellZack("value", "").catch(() => ({ error: "That didn't go through. Text Zack at 256-783-5077." }));
    if ("error" in out) { setErr(out.error); setState("idle"); return; }
    setState("sent");
  }
  return (<>
    <button type="button" className="pl-send pl-send2" disabled={state === "busy" || readOnly} onClick={send}>
      {readOnly ? "Read only in View as client" : state === "busy" ? "Sending..." : "Ask Zack for my home's value"}
    </button>
    {err && <span className="pl-err" role="alert">{err}</span>}
  </>);
}
