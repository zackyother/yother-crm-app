"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { criteriaToQuery } from "@/lib/mls";
import {
  APP_AGES, beforeLeadPaintRule, missingOn, visibleFields, visibleSteps, wishToCriteria,
  type Answer, type Answers, type AppAnswer, type Field, type FormKind, type Tip,
} from "@/lib/forms";
import { Icon, ICON } from "../card-bits";
import { InfoTip } from "../info-tip";
import { saveForm, sendForm } from "./actions";

type Props = {
  deal: string; kind: FormKind; initial: Answers; prefilled: string[]; startAt: number; sentAt: string | null;
  back: string; readOnly: boolean; matches: string | null; hasHomes: boolean;
  help: Help;
};
// The answers behind the small "i"s, picked on the server so the whole list stays out of this page's code.
export type Help = Record<string, { q: string; lines: string[] }>;

// One page of questions at a time. Answers save about a second after each change and on every
// Next or Back, so a client can close the page and pick up where they stopped, on any device.
export function Wizard(p: Props) {
  const router = useRouter();
  const [a, setA] = useState<Answers>(p.initial);
  const [at, setAt] = useState(p.startAt);
  const [miss, setMiss] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const [note, setNote] = useState<"" | "saving" | "saved" | "failed">("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const latest = useRef(a);
  const step = useRef(at);
  const dirty = useRef(new Set(p.prefilled));      // answers not saved yet
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const steps = visibleSteps(p.kind, a);
  const cur = Math.min(at, steps.length - 1);
  const S = steps[cur];
  const last = cur === steps.length - 1;
  const pct = Math.round(((cur + 1) / steps.length) * 100);

  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (p.readOnly) return true;
    const keys = [...dirty.current];
    dirty.current.clear();
    setNote("saving");
    const out = await saveForm(p.deal, p.kind, Object.fromEntries(keys.map((k) => [k, latest.current[k] ?? ""])), step.current).catch(() => ({ error: "x" }));
    if ("error" in out) { keys.forEach((k) => dirty.current.add(k)); setNote("failed"); return false; }
    setNote("saved");
    return true;
  }, [p.deal, p.kind, p.readOnly]);

  // Leaving mid-typing (switching apps, closing the tab) saves what's there.
  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden" && dirty.current.size && timer.current) void flush(); };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); if (timer.current) void flush(); };
  }, [flush]);

  function set(k: string, v: Answer) {
    if (p.readOnly) return;
    const next = { ...latest.current, [k]: v };
    latest.current = next;
    setA(next);
    dirty.current.add(k);
    setMiss((m) => m.filter((x) => x !== k));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 1200);
  }
  function go(i: number) {
    step.current = i;
    setAt(i); setMiss([]); setErr("");
    top.current?.scrollIntoView({ block: "start" });
    top.current?.focus({ preventScroll: true });
  }
  function showMissing(fields: Field[]) {
    setMiss(fields.map((f) => f.k));
    setErr(`Please fill in: ${fields.map((f) => f.l).join(", ")}.`);
    document.getElementById(`q-${fields[0].k}`)?.focus();
  }
  async function next() {
    if (!p.readOnly) {
      const m = missingOn(S, a);
      if (m.length) return showMissing(m);
    }
    if (!last) { go(cur + 1); void flush(); return; }
    if (p.readOnly) return;
    setBusy(true); setErr("");
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const keys = [...dirty.current];
    const out = await sendForm(p.deal, p.kind, Object.fromEntries(keys.map((k) => [k, latest.current[k] ?? ""]))).catch(() => ({ error: "That didn't go through. Try again, or text Zack at 256-783-5077.", missing: undefined }));
    setBusy(false);
    if ("error" in out) {
      const where = out.missing ? steps.findIndex((s) => s.f.some((f) => out.missing!.includes(f.k))) : -1;
      if (where >= 0) { go(where); setMiss(out.missing!); }
      setErr(out.error);
      return;
    }
    dirty.current.clear();
    setDone(true);
    window.scrollTo(0, 0);
  }
  async function prev() {
    if (cur > 0) { go(cur - 1); void flush(); return; }
    setBusy(true);
    const ok = await flush();
    setBusy(false);
    if (ok) router.push(p.back); else setErr("That didn't save. Check your connection and try again.");
  }

  if (done) {
    const homes = p.hasHomes ? `/homes?${criteriaToQuery(wishToCriteria(a)).toString()}` : null;
    return (
      <main className="p-main">
        <section className="p-card c-empty-sm q-done" role="status">
          <span className="q-done-ic"><Icon d={ICON.check} size={26} /></span>
          <h2>Sent to Zack</h2>
          <p className="p-sub">{p.kind === "sell"
            ? "Zack goes over your answers with you before anything goes on ValleyMLS. You can come back and change them anytime."
            : homes ? "Zack will start lining up homes that fit. We also saved it as a home search, so you can see what fits right now." : "Zack will start lining up homes that fit. You can come back and change your list anytime."}</p>
          <div className="p-actions">
            {p.kind === "buy" && homes && <Link className="p-btn2" href={homes}>See matches</Link>}
            <Link className="p-btn" href={p.back}>Back to my dashboard</Link>
          </div>
        </section>
      </main>
    );
  }

  return (<>
    <main className="p-main q-main">
      <div className="q-prog" ref={top} tabIndex={-1} aria-label={`Step ${cur + 1} of ${steps.length}: ${S.t}`}>
        <div className="q-prog-row"><span>Step {cur + 1} of {steps.length}</span>
          <span aria-live="polite" className={note === "failed" ? "is-bad" : ""}>{p.readOnly ? "" : note === "saving" ? "Saving…" : note === "failed" ? "Not saved yet" : note === "saved" ? "Saved" : "Saves as you go"}</span></div>
        <div className="q-bar"><span style={{ width: `${pct}%` }} /></div>
      </div>

      {p.sentAt && cur === 0 && !p.readOnly && (
        <p className="p-note q-sent"><Icon d={ICON.check} size={16} /><span>You sent this to Zack on {new Date(p.sentAt).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })}. Change anything you like, then send it again on the last step.{p.matches && <> <Link href={p.matches}>See homes that match</Link></>}</span></p>
      )}

      <div className="q-title"><div className="q-title-row"><h2>{S.t}</h2><Info tip={S.tip} label={S.t} help={p.help} /></div><span className="p-sub">{S.d}</span></div>

      <fieldset className="p-card q-card" disabled={p.readOnly} key={S.t}>
        <legend className="q-sr">{S.t}</legend>
        {visibleFields(S, a).map((f) => <Row key={f.k} f={f} v={a[f.k]} bad={miss.includes(f.k)} help={p.help} set={(v) => set(f.k, v)} />)}
      </fieldset>

      {p.kind === "sell" && S.f.some((f) => f.k === "built") && beforeLeadPaintRule(a) && (
        <p className="p-note q-lead"><Icon d={ICON.book} size={16} /><span>Homes built before 1978 need a federal lead-based paint disclosure and an EPA pamphlet. Zack adds them to your paperwork.</span></p>
      )}
      <span className="p-fine">{S.f.some((f) => f.req) && <>Fields with <b className="q-req">*</b> are required. </>}Only the people on your deal and Zack can see your answers.</span>
    </main>
    <div className="q-foot">
      {err && <p className="q-err" role="alert">{err}</p>}
      <div className="p-actions">
        <button type="button" className="p-btn2" onClick={prev} disabled={busy}>{cur ? "Back" : p.readOnly ? "Close" : "Save for later"}</button>
        <button type="button" className="p-btn" onClick={next} disabled={busy || (p.readOnly && last)}>{busy ? "One moment…" : last ? (p.sentAt ? "Send again" : "Send to Zack") : "Next"}</button>
      </div>
    </div>
  </>);
}

// The small "i": plain words from the Ask Zack anything answers.
function Info({ tip, label, help }: { tip?: Tip; label: string; help: Help }) {
  const a = tip ? help[tip.id] : null;
  return a ? <InfoTip label={label.replace(/\?$/, "")} name={a.q} title={a.q} lines={a.lines} answerId={tip!.id} topic={tip!.topic} ask="Hi Zack, a question about my form: " /> : null;
}

function Row({ f, v, bad, help, set }: { f: Field; v: Answer | undefined; bad: boolean; help: Help; set: (v: Answer) => void }) {
  const id = `q-${f.k}`;
  const text = typeof v === "string" ? v : "";
  const name = <>{f.l}{f.req && <b className="q-req" aria-hidden="true"> *</b>}</>;
  const info = <Info tip={f.tip} label={f.l} help={help} />;
  const cls = `q-f${f.half ? " is-half" : ""}${bad ? " is-bad" : ""}`;

  if (f.type === "app") {
    const x: AppAnswer = v && typeof v === "object" && !Array.isArray(v) ? v : { age: "", stays: true };
    return (
      <div className="q-app">
        <label htmlFor={id}>{f.l}</label>
        <select id={id} value={x.age} onChange={(e) => set({ ...x, age: e.target.value })}><option value="">Age…</option>{APP_AGES.map((o) => <option key={o}>{o}</option>)}</select>
        <label className="q-stays"><input type="checkbox" checked={x.stays && x.age !== "None"} disabled={x.age === "None"} onChange={(e) => set({ ...x, stays: e.target.checked })} /> Stays<span className="q-sr"> ({f.l})</span></label>
      </div>
    );
  }
  if (f.type === "seg" || f.type === "chips") {
    const many = f.type === "chips";
    const on = (o: string) => (many ? Array.isArray(v) && v.includes(o) : v === o);
    const pick = (o: string) => {
      if (!many) return set(v === o ? "" : o);   // tapping a choice again clears it
      const list = Array.isArray(v) ? v : [];
      set(list.includes(o) ? list.filter((x) => x !== o) : [...list, o]);
    };
    return (
      <div className={cls} role="group" aria-labelledby={`${id}-l`}>
        <span className="q-l"><span id={`${id}-l`}>{name}</span>{info}</span>
        <div className="q-pills">{f.o!.map((o, i) => <button key={o} id={i ? undefined : id} type="button" aria-pressed={on(o)} className={`q-pill${on(o) ? " on" : ""}`} onClick={() => pick(o)}>{o}</button>)}</div>
      </div>
    );
  }
  const shared = { id, value: text, "aria-invalid": bad || undefined, "aria-required": f.req || undefined };
  return (
    <div className={cls}>
      <span className="q-l"><label htmlFor={id}>{name}</label>{info}</span>
      {f.type === "area" ? <textarea {...shared} rows={3} maxLength={1500} placeholder={f.ph} onChange={(e) => set(e.target.value)} />
        : f.type === "sel" ? <select {...shared} onChange={(e) => set(e.target.value)}><option value="">Choose…</option>{f.o!.map((o) => <option key={o}>{o}</option>)}</select>
        : <input {...shared} type={f.type === "date" ? "date" : "text"} inputMode={f.type === "num" ? "decimal" : undefined} maxLength={160} placeholder={f.ph} onChange={(e) => set(e.target.value)} />}
    </div>
  );
}
