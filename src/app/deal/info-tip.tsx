"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, ICON, ZACK_SMS } from "./card-bits";

// The small "i" next to an offer term. Opens a short plain-words explanation: a bottom sheet on
// phones, a centered card on computers. Built on the browser's own <dialog>, so Esc, focus and
// screen readers work without extra code. Text comes from src/lib/answers.ts (`short`), the same
// source as the Ask Zack anything page, so the two never disagree.
export function InfoTip({ label, title, lines, answerId, topic = "offers", ask, name, fine = "General information, not advice. Your contract has the final word." }: { label: string; title: string; lines: string[]; answerId: string; topic?: string; ask?: string; name?: string; fine?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const hid = useId();
  // The sheet is drawn at the page level (inside the portal shell, so light/dark colors still
  // apply) rather than inside the offer card, so the card's own styles can't leak into it.
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => { setHost(btn.current?.closest(".p-shell") ?? document.body); }, []);
  const close = () => ref.current?.close();
  return (<>
    <button ref={btn} type="button" className="c-i" aria-label={name ?? `What does ${label.toLowerCase()} mean?`} aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>i</button>
    {host && createPortal(<dialog ref={ref} className="c-sheet" aria-labelledby={hid} onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div className="c-sheet-in">
        <span className="c-sheet-grab" aria-hidden="true" />
        <div className="c-sheet-head">
          <h2 id={hid}>{title}</h2>
          <button type="button" className="c-sheet-x" aria-label="Close" onClick={close}>×</button>
        </div>
        <div className="c-sheet-body">{lines.map((l) => <p key={l}>{l}</p>)}</div>
        <span className="p-fine">{fine}</span>
        <div className="p-actions">
          <Link className="p-btn2" href={`/answers?topic=${topic}#${answerId}`} onClick={close}>Read more</Link>
          <a className="p-btn" href={`${ZACK_SMS}?&body=${encodeURIComponent(ask ?? `Hi Zack, a question about ${label.toLowerCase()} on this offer: `)}`}><Icon d={ICON.chat} /> Text Zack</a>
        </div>
      </div>
    </dialog>, host)}
  </>);
}
