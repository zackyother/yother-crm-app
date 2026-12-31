"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { say, telOf, type Who } from "@/lib/snap-wording";
import { SOLD, type NewAddress } from "@/lib/sold";
import { sendNewAddress } from "./sold-actions";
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

// "Where should Zack reach you?" Shows what they sent last, and lets them change it.
export function AddressCard({ dealId, who, sent, readOnly }: { dealId: string; who: Who; sent: (NewAddress & { on: string }) | null; readOnly: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [street, setStreet] = useState(""), [city, setCity] = useState(""), [moving, setMoving] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<"" | "needStreet" | "needCity" | "badDate" | "tooMany" | "trouble">("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (readOnly || busy) return;
    setBusy(true); setErr("");
    const out = await sendNewAddress(dealId, street, city, moving).catch(() => ({ error: "trouble" as const }));
    setBusy(false);
    if ("error" in out) return setErr(out.error);
    setEditing(false); setStreet(""); setCity(""); setMoving("");
    router.refresh();
  }

  if (sent && !editing) {
    return (
      <section className="p-card" aria-labelledby="sw-addr-h">
        <div className="p-row"><h2 id="sw-addr-h">{SOLD.has}</h2><span className="hub-tag">{say(SOLD.hasTag, who)}</span></div>
        <p className="sw-addr">{sent.where}{sent.moving && <span className="p-sub">{SOLD.moves.replace("{date}", () => sent.moving!)}</span>}</p>
        <span className="p-sub">{SOLD.hasSub.replace("{date}", sent.on)}</span>
        {!readOnly && <button type="button" className="hub-mini sw-change" onClick={() => setEditing(true)}>{SOLD.change}</button>}
      </section>
    );
  }
  return (
    <section className="p-card" aria-labelledby="sw-addr-h">
      <h2 id="sw-addr-h">{say(SOLD.where, who)}</h2>
      <p className="p-sub sw-lead">{say(SOLD.whereSub, who)}</p>
      <form className="sw-form" onSubmit={send} noValidate>
        <label>{SOLD.street}<input value={street} onChange={(e) => setStreet(e.target.value)} autoComplete="street-address" placeholder={SOLD.streetLike} maxLength={120} aria-invalid={err === "needStreet"} /></label>
        <label>{SOLD.city}<input value={city} onChange={(e) => setCity(e.target.value)} placeholder={SOLD.cityLike} maxLength={80} aria-invalid={err === "needCity"} /></label>
        <label>{SOLD.date}<input type="date" value={moving} onChange={(e) => setMoving(e.target.value)} aria-invalid={err === "badDate"} /></label>
        {err && <p className="sw-err" role="alert">{say(SOLD[err], who)}{(err === "trouble" || err === "tooMany") && <> <a href={`sms:${telOf(who)}`}>Text {who.agent}</a></>}</p>}
        <button className="p-btn" disabled={busy || readOnly}>{readOnly ? SOLD.readOnly : busy ? SOLD.sending : say(SOLD.send, who)}</button>
        {sent && <button type="button" className="link" onClick={() => { setEditing(false); setErr(""); }}>{SOLD.keep}</button>}
      </form>
    </section>
  );
}
