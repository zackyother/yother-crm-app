"use client";
import { useEffect, useState } from "react";
import { askZack } from "./actions";
import { OFFER, say, SNAP, telOf, type Who } from "@/lib/snap-wording";

const Shell = ({ title, onClose, body, foot }: { title: string; onClose: () => void; body: React.ReactNode; foot: React.ReactNode }) => {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [onClose]);
  return (<>
    <div className="hs-scrim" onClick={onClose} />
    <div className="hs-sheet hs-ask sn-sheet" role="dialog" aria-modal="true" aria-label={title}>
      <div className="hs-sheet-head"><h2>{title}</h2><button type="button" className="hs-close" aria-label="Close" onClick={onClose}>×</button></div>
      <div className="hs-sheet-body">{body}</div>
      <div className="hs-sheet-foot">{foot}</div>
    </div>
  </>);
};

type Sheet = { who: Who; canSend: boolean; onClose: () => void; onSent: () => void };

// "Start an offer": a request to the agent, never an offer. It has no box for a price on purpose. What
// a buyer would pay is private until they've gone over how the agent works for them, and on the
// agent's own listing he already works for the seller.
export function OfferSheet({ who, canSend, listingKey, address, backup, notes, fine, onClose, onSent }: Sheet & { listingKey: string; address: string; backup: boolean; notes: string[]; fine: string[] }) {
  const [pay, setPay] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const S = (l: string) => say(l, who);
  async function send() {
    setBusy(true); setErr("");
    const body = [backup ? "I'd like to ask about a backup offer." : "I'd like to talk about making an offer.", pay && `Paying with: ${pay}.`, note.trim()].filter(Boolean).join(" ").slice(0, 1000);
    const out = await askZack(listingKey, "offer", body).catch(() => ({ error: `That didn't go through. Text ${who.agent} at ${who.phone}.` }));
    setBusy(false);
    if ("error" in out) return setErr(out.error);
    onSent(); onClose();
  }
  return (
    <Shell title={S(backup ? OFFER.backupTitle : OFFER.title)} onClose={onClose}
      body={<>
        <div className="sn-intro"><b>{address}</b><p>{S(backup ? OFFER.backupIntro : OFFER.intro)}</p><p><b>{S(OFFER.notYet)}</b></p></div>
        {notes.map((x) => <p key={x} className="p-note">{x}</p>)}
        <div className="hs-group"><h3>{S(OFFER.pay)}</h3>
          <div className="sn-pays" role="group" aria-label={S(OFFER.pay)}>
            {OFFER.pays.map((x) => <button key={x} type="button" className={pay === x ? "on" : ""} aria-pressed={pay === x} onClick={() => setPay(pay === x ? "" : x)}>{x}</button>)}
          </div>
        </div>
        <div className="hs-group"><h3><label htmlFor="offer-note">{S(OFFER.note)}</label></h3>
          <textarea id="offer-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={700} placeholder={S(OFFER.noteHint)} />
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <p className="p-sub">{fine.map((x) => `${x} `)}{S(OFFER.call)} <a href={`tel:${telOf(who)}`}>Call {who.agent}</a>.</p>
        {!canSend && <p className="p-note">{S(OFFER.preview)}</p>}
      </>}
      foot={<><button type="button" className="hs-ghost" onClick={onClose}>Cancel</button><button type="button" disabled={busy || !canSend} onClick={send}>{busy ? "Sending…" : S(OFFER.send)}</button></>} />
  );
}

// "Ask Zack to check": a home with no listing. Only what the client types is sent, never the picture.
export function CheckSheet({ who, canSend, typed, onClose, onSent }: Sheet & { typed: string }) {
  const S = (l: string) => say(l, who);
  const [body, setBody] = useState(`${S(SNAP.askCheckBody)}${typed}`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function send() {
    setBusy(true); setErr("");
    const out = await askZack(null, "question", body).catch(() => ({ error: `That didn't go through. Text ${who.agent} at ${who.phone}.` }));
    setBusy(false);
    if ("error" in out) return setErr(out.error);
    onSent(); onClose();
  }
  return (
    <Shell title={S(SNAP.askCheckTitle)} onClose={onClose}
      body={<>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} aria-label="Your message" />
        {err && <p className="err" role="alert">{err}</p>}
        {!canSend && <p className="p-note">{S(OFFER.preview)}</p>}
      </>}
      foot={<><button type="button" className="hs-ghost" onClick={onClose}>Cancel</button><button type="button" disabled={busy || !canSend || !body.trim()} onClick={send}>{busy ? "Sending…" : S(OFFER.send)}</button></>} />
  );
}
