"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { COPY } from "@/lib/listing-copy";
import { say, telOf, type Who } from "@/lib/snap-wording";
import { saveListingCopy } from "../listing-copy-actions";

// "Approve my listing", then one plain question with the price on it. Nothing happens on the first tap.
export function ApproveButton({ deal, seen, price, priceText, street, who, readOnly }: { deal: string; seen: string | null; price: number; priceText: string; street: string; who: Who; readOnly: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const hid = useId();
  const [host, setHost] = useState<Element | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { setHost(btn.current?.closest(".p-shell") ?? document.body); }, []);
  const close = () => ref.current?.close();
  async function yes() {
    setBusy(true); setErr("");
    const out = await saveListingCopy(deal, "approve_listing", seen, undefined, price).catch(() => ({ error: "trouble" as const }));
    setBusy(false);
    if ("error" in out) return setErr(out.error === "newer" ? COPY.newer : say(COPY.trouble, who));
    close();
    router.refresh();
    window.scrollTo(0, 0);
  }
  return (<>
    <div className="q-foot"><div className="p-actions"><button ref={btn} type="button" className="p-btn" disabled={readOnly} aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>{COPY.goButton}</button></div></div>
    {host && createPortal(<dialog ref={ref} className="c-sheet" aria-labelledby={hid} onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div className="c-sheet-in">
        <span className="c-sheet-grab" aria-hidden="true" />
        <div className="c-sheet-head"><h2 id={hid}>{COPY.sheetTitle}</h2><button type="button" className="c-sheet-x" aria-label="Close" onClick={close}>×</button></div>
        <div className="ld-sheet-row"><span>{street}</span><b>{priceText}</b></div>
        <div className="c-sheet-body"><p>{say(COPY.sheetBody, who)}</p></div>
        {err && <p className="q-err" role="alert">{err} <a href={`sms:${telOf(who)}`}>Text {who.agent}</a></p>}
        <div className="p-actions">
          <button type="button" className="p-btn2" onClick={close}>{COPY.sheetNo}</button>
          <button type="button" className="p-btn" disabled={busy} onClick={yes}>{busy ? "One moment…" : COPY.sheetYes}</button>
        </div>
      </div>
    </dialog>, host)}
  </>);
}
