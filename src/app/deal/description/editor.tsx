"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { applyTip, COPY, MAX_COPY, tipIsIn, type ListingCopy, type Tip } from "@/lib/listing-copy";
import { say, telOf, type Who } from "@/lib/snap-wording";
import { Avatar, Icon, ICON } from "../card-bits";
import { saveListingCopy } from "../listing-copy-actions";

type Props = { deal: string; copy: ListingCopy; start: string; starter: string; who: Who; back: string; next: "wait" | "ask" | "done"; approveHref: string; readOnly: boolean; help: React.ReactNode };
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" });

// One text box, a few suggestions to tap, one button. What they type is kept about a second after
// they stop, so they can close the page and come back on any device.
export function DescriptionEditor(p: Props) {
  const router = useRouter();
  const [text, setText] = useState(p.start);
  const [note, setNote] = useState<"" | "saving" | "saved" | "failed">("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"" | "send" | "approve">("");
  const latest = useRef(p.start);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const S = (l: string, more?: Record<string, string>) => say(l, p.who, more);
  const agent = p.copy.agent, approved = p.copy.approved, seen = agent?.at ?? null;

  const flush = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (p.readOnly || !dirty.current) return;
    dirty.current = false;
    setNote("saving");
    const out = await saveListingCopy(p.deal, "save", seen, latest.current).catch(() => ({ error: "trouble" as const }));
    if ("error" in out) { dirty.current = true; setNote("failed"); if (out.error === "newer") setErr(COPY.newer); return; }
    setNote("saved");
  }, [p.deal, p.readOnly, seen]);

  // Leaving mid-typing (switching apps, going back) keeps what's there.
  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden") void flush(); };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); void flush(); };
  }, [flush]);

  function set(v: string) {
    if (p.readOnly) return;
    latest.current = v; dirty.current = true;
    setText(v); setErr("");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 1200);
  }
  function apply(t: Tip) {
    set(applyTip(latest.current, t).slice(0, MAX_COPY));
    box.current?.classList.remove("ld-flash");
    void box.current?.offsetWidth;   // restarts the highlight when two are tapped in a row
    box.current?.classList.add("ld-flash");
  }
  async function act(action: "send" | "approve" | "change") {
    setBusy(true); setErr("");
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    dirty.current = false;
    const out = await saveListingCopy(p.deal, action, seen, latest.current).catch(() => ({ error: "trouble" as const }));
    setBusy(false);
    if ("error" in out) { dirty.current = action !== "change"; setErr(out.error === "newer" ? COPY.newer : S(COPY.trouble)); return; }
    if (action === "change") { router.refresh(); return; }
    setDone(action);
    router.refresh();
    window.scrollTo(0, 0);
  }

  if (done === "send") return (
    <main className="p-main">
      <section className="p-card c-empty-sm q-done" role="status">
        <span className="q-done-ic"><Icon d={ICON.check} size={26} /></span>
        <h2>{S(COPY.sentTitle)}</h2><p className="p-sub">{S(COPY.sentBody)}</p>
        <div className="p-actions"><button type="button" className="p-btn2" onClick={() => setDone("")}>Keep writing</button><Link className="p-btn" href={p.back}>{COPY.back}</Link></div>
      </section>
    </main>
  );

  if (approved || done === "approve") return (
    <main className="p-main">
      <section className="p-card ld-ok" role="status">
        <span className="q-done-ic"><Icon d={ICON.check} size={24} /></span>
        <div><h2>{COPY.okTitle}</h2><p className="p-sub">{S(p.next === "done" ? COPY.okDone : p.next === "ask" ? COPY.okAsk : COPY.okBody, { date: day(approved?.at ?? new Date().toISOString()) })}</p></div>
      </section>
      <section className="p-card"><p className="ld-read">{approved?.text ?? text}</p></section>
      {err && <p className="q-err" role="alert">{err}</p>}
      <div className="p-actions">
        <button type="button" className="p-btn2" disabled={busy || p.readOnly || !approved} onClick={() => act("change")}>{COPY.change}</button>
        {p.next === "ask" ? <Link className="p-btn" href={p.approveHref}>See my listing</Link> : <Link className="p-btn" href={p.back}>{COPY.back}</Link>}
      </div>
    </main>
  );

  const empty = !text.trim();
  return (<>
    <main className="p-main q-main">
      {agent ? <p className="p-note q-sent"><Icon d={ICON.file} size={16} /><span>{S(COPY.newNote, { date: day(agent.at) })}</span></p>
        : p.copy.sent ? <p className="p-note q-sent"><Icon d={ICON.check} size={16} /><span>{S(COPY.sentNote, { date: day(p.copy.sent.at) })}</span></p>
        : <p className="p-note q-sent"><Icon d={ICON.file} size={16} /><span>{S(COPY.writeHint)}</span></p>}

      <section className="p-card ld-card">
        <div className="ld-row">
          <span className="ld-lab"><label htmlFor="ld-text">{S(agent ? COPY.theirs : COPY.yours)}</label>{p.help}</span>
          <span aria-live="polite" className={`p-sub${note === "failed" ? " is-bad" : ""}`}>{p.readOnly ? "" : note === "saving" ? "Saving…" : note === "failed" ? "Not saved yet" : note === "saved" ? "Saved" : "Saves as you go"}</span>
        </div>
        <textarea id="ld-text" ref={box} rows={7} maxLength={MAX_COPY} value={text} readOnly={p.readOnly} placeholder={COPY.placeholder} onChange={(e) => set(e.target.value)} onBlur={() => void flush()} />
        {empty && p.starter && !p.readOnly && <button type="button" className="p-btn2 ld-starter" onClick={() => set(p.starter)}>{COPY.starter}</button>}
      </section>

      {!!agent?.tips.length && (
        <section className="p-card ld-tips" aria-labelledby="ld-tips-h">
          <div className="c-update-head"><Avatar size="sm" /><div><b id="ld-tips-h">{S(COPY.tips)}</b><span className="p-sub">{COPY.tipsSub}</span></div></div>
          <ul>
            {agent.tips.map((t) => {
              const on = tipIsIn(text, t);
              return (
                <li key={t.id}>
                  <span>{t.note}<span className="p-sub">&ldquo;{t.words}&rdquo;</span></span>
                  <button type="button" className={`ld-pill${on ? " on" : ""}`} disabled={on || p.readOnly} onClick={() => apply(t)} aria-label={`${on ? COPY.applied : COPY.apply}: ${t.note}`}>{on ? <><Icon d={ICON.check} size={14} /> {COPY.applied}</> : COPY.apply}</button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <span className="p-fine">{S(COPY.review)} Only the people on your deal and {p.who.agent} can see this.</span>
    </main>
    <div className="q-foot">
      {err && <p className="q-err" role="alert">{err}{err === COPY.newer ? <> <button type="button" className="link" onClick={() => window.location.reload()}>Reload</button></> : <> <a href={`sms:${telOf(p.who)}`}>Text {p.who.agent}</a></>}</p>}
      <div className="p-actions">
        <button type="button" className="p-btn" disabled={busy || empty || p.readOnly} onClick={() => act(agent ? "approve" : "send")}>{busy ? "One moment…" : S(agent ? COPY.approve : p.copy.sent ? COPY.sendAgain : COPY.send)}</button>
      </div>
    </div>
  </>);
}
