"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CalSheet } from "@/lib/calendar";
import { CAL } from "@/lib/calendar-wording";
import { Icon } from "./card-bits";
import "./add-to-calendar.css";

const CALENDAR = "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4";

// "Add to calendar": a quiet button that opens the same sheet as the "i" tips, with one line per
// calendar. Phones don't say which calendar someone uses, so we ask, once, by name. The sheet is
// only drawn while it's open. Everything in it is worked out on the server (src/lib/calendar.ts).
export function AddToCalendar({ sheet, label, name, big = false }: { sheet: CalSheet; label: string; name?: string; big?: boolean }) {
  const [host, setHost] = useState<Element | null>(null);
  const btn = useRef<HTMLButtonElement>(null), ref = useRef<HTMLDialogElement>(null), hid = useId();
  useEffect(() => { if (host) ref.current?.showModal(); }, [host]);
  const close = () => ref.current?.close();
  return (<>
    <button ref={btn} type="button" className={big ? "p-btn2 cal-big" : "link cal-add"} aria-label={name} aria-haspopup="dialog" onClick={() => setHost(btn.current?.closest(".p-shell") ?? document.body)}><Icon d={CALENDAR} size={big ? 18 : 15} /> {label}</button>
    {host && createPortal(<dialog ref={ref} className="c-sheet" aria-labelledby={hid} onClose={() => setHost(null)} onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div className="c-sheet-in">
        <span className="c-sheet-grab" aria-hidden="true" />
        <div className="c-sheet-head">
          <h2 id={hid}>{CAL.title}</h2>
          <button type="button" className="c-sheet-x" aria-label="Close" onClick={close}>×</button>
        </div>
        <div className="cal-what"><b>{sheet.what}</b>{sheet.when && <span>{sheet.when}</span>}</div>
        {sheet.warn && <p className="cal-warn">{sheet.warn}</p>}
        <div className="cal-rows">
          {sheet.rows.map((r) => (
            <a key={r.name} href={r.href} onClick={() => setTimeout(close, 300)} {...(r.away ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
              <span><b>{r.name}</b><span className="p-sub">{r.sub}</span></span>
              <Icon d="M9 5l7 7-7 7" />
            </a>
          ))}
        </div>
        {sheet.hint && <p className="cal-copy">{sheet.hint}</p>}
        <p className="cal-copy">{sheet.copy}</p>
      </div>
    </dialog>, host)}
  </>);
}
