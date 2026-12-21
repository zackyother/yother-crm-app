"use client";

import Link from "next/link";
import { useId, useRef } from "react";
import { Icon, ICON, ZACK_SMS } from "./card-bits";

// The small "i" next to an offer term. Opens a short plain-words explanation: a bottom sheet on
// phones, a centered card on computers. Built on the browser's own <dialog>, so Esc, focus and
// screen readers work without extra code. Text comes from src/lib/answers.ts (`short`), the same
// source as the Ask Zack anything page, so the two never disagree.
export function InfoTip({ label, title, lines, answerId }: { label: string; title: string; lines: string[]; answerId: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const hid = useId();
  const close = () => ref.current?.close();
  return (<>
    <button type="button" className="c-i" aria-label={`What does ${label} mean?`} aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>i</button>
    <dialog ref={ref} className="c-sheet" aria-labelledby={hid} onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div className="c-sheet-in">
        <span className="c-sheet-grab" aria-hidden="true" />
        <div className="c-sheet-head">
          <h2 id={hid}>{title}</h2>
          <button type="button" className="c-sheet-x" aria-label="Close" onClick={close}>×</button>
        </div>
        <div className="c-sheet-body">{lines.map((l) => <p key={l}>{l}</p>)}</div>
        <span className="p-fine">General information, not advice. Your contract has the final word.</span>
        <div className="p-actions">
          <Link className="p-btn2" href={`/answers?topic=offers#${answerId}`} onClick={close}>Read more</Link>
          <a className="p-btn" href={`${ZACK_SMS}?&body=${encodeURIComponent(`Hi Zack, a question about ${label.toLowerCase()} on this offer: `)}`}><Icon d={ICON.chat} /> Text Zack</a>
        </div>
      </div>
    </dialog>
  </>);
}
