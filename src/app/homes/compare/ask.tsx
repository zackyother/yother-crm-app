"use client";
import { useCallback, useState } from "react";
import { Avatar } from "@/app/deal/card-bits";
import { AskSheet } from "../ask-sheet";

// "Want Zack's take?" The question lands on Today, like every other one. The sheet sits beside the card
// and not in it, so the card's own button styles stay out of it.
export function CompareAsk({ words, start }: { words: { take: string; sub: string; ask: string; sent: string }; start: string }) {
  const [open, setOpen] = useState(false), [toast, setToast] = useState("");
  const close = useCallback(() => setOpen(false), []);
  return (<>
    <section className="p-card cp-take">
      <Avatar size="md" />
      <div><b>{words.take}</b><span className="p-sub">{words.sub}</span></div>
      <button type="button" className="cp-ask" aria-haspopup="dialog" onClick={() => setOpen(true)}>{words.ask}</button>
    </section>
    {open && <AskSheet listingKey={null} address={null} start={start} title={words.ask} onClose={close} onSent={() => { setToast(words.sent); setTimeout(() => setToast(""), 3500); }} />}
    {toast && <div className="hs-toast" role="status">{toast}</div>}
  </>);
}
