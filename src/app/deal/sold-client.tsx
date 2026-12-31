"use client";
import { useEffect, useState } from "react";
import { SOLD } from "@/lib/sold";
import { loadTicks, saveTicks } from "./hub-client";

// The moving checklist. Like the rest of the after-closing ticks, these stay on the client's own phone:
// they're private to-dos, and nothing the agent needs to see.
export function MovingList({ dealId, title, items }: { dealId: string; title: string; items: { id: string; text: string; tip: React.ReactNode }[] }) {
  const [on, setOn] = useState<Record<string, string>>({});
  useEffect(() => { setOn(loadTicks()); }, []);
  const k = (id: string) => `${dealId}:move:${id}`;
  const flip = (id: string) => { const next = loadTicks(); if (next[k(id)]) delete next[k(id)]; else next[k(id)] = "1"; saveTicks(next); setOn(next); };
  const n = items.filter((i) => on[k(i.id)]).length;
  return (<>
    <div className="p-row"><h2 id="sw-move-h">{title}</h2><span className="p-sub" aria-live="polite">{SOLD.done.replace("{n}", String(n)).replace("{all}", String(items.length))}</span></div>
    <ul className="hub-checks sw-checks">
      {items.map((i) => (
        <li key={i.id}>
          <label><input type="checkbox" checked={!!on[k(i.id)]} onChange={() => flip(i.id)} /><span>{i.text}</span></label>
          {i.tip}
        </li>
      ))}
    </ul>
    <span className="p-fine">{SOLD.kept}</span>
  </>);
}
