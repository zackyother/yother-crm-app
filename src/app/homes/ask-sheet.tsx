"use client";
import { useEffect, useState } from "react";
import { askZack } from "./actions";

// "Ask Zack": a question or a tour request that lands on Zack's Today list, with a text as backup.
export function AskSheet({ listingKey, address, onClose, onSent, tour, start, title }: { listingKey: string | null; address: string | null; onClose: () => void; onSent: () => void; tour?: boolean; start?: string; title?: string }) {
  const [kind, setKind] = useState<"question" | "tour">(tour ? "tour" : "question");
  const [body, setBody] = useState(start ?? (address ? (tour ? `I'd like to see ${address}. ` : `Question about ${address}: `) : "I'm looking for "));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  async function send() {
    setBusy(true); setErr("");
    const out = await askZack(listingKey, kind, body).catch(() => ({ error: "That didn't go through. Text Zack at 256-783-5077." }));
    setBusy(false);
    if ("error" in out) return setErr(out.error);
    onSent(); onClose();
  }
  return (
    <>
      <div className="hs-scrim" onClick={onClose} />
      <div className="hs-sheet hs-ask" role="dialog" aria-modal="true" aria-label={title ?? "Ask Zack"}>
        <div className="hs-sheet-head"><h2>{title ?? (listingKey ? "Ask Zack about this home" : "Tell Zack what you're looking for")}</h2><button type="button" className="hs-close" aria-label="Close" onClick={onClose}>×</button></div>
        <div className="hs-sheet-body">
          {listingKey && (
            <div className="hs-seg" role="group" aria-label="What would you like?">
              <button type="button" className={`hs-seg-b${kind === "question" ? " on" : ""}`} onClick={() => { setKind("question"); if (address) setBody(`Question about ${address}: `); }}>Ask a question</button>
              <button type="button" className={`hs-seg-b${kind === "tour" ? " on" : ""}`} onClick={() => { setKind("tour"); if (address) setBody(`I'd like to see ${address}. `); }}>Request a tour</button>
            </div>
          )}
          <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} aria-label="Your message" autoFocus
            placeholder={listingKey ? "" : "Area, price range, must-haves, timing…"} />
          {kind === "tour" && <p className="p-sub">Add a couple of days and times that work. Zack will confirm.</p>}
          {err && <p className="err" role="alert">{err}</p>}
          <p className="p-sub">This goes straight to Zack, and he&rsquo;ll get back to you. Prefer to text? <a href={`sms:+12567835077?&body=${encodeURIComponent(body)}`}>Text Zack instead</a>.</p>
        </div>
        <div className="hs-sheet-foot">
          <button type="button" className="hs-ghost" onClick={onClose}>Cancel</button>
          <button type="button" disabled={busy || !body.trim()} onClick={send}>{busy ? "Sending…" : "Send to Zack"}</button>
        </div>
      </div>
    </>
  );
}
