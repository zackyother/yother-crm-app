"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { askZack, saveSearch } from "@/app/homes/actions";
import { money } from "@/app/homes/format";
import { shown as shownAddr } from "@/app/homes/home-card";
import type { Event } from "@/lib/assistant/run";
import type { Draft, SearchShown } from "@/lib/assistant/tools";
import "./assistant.css";

// The page assistant: optional help that clients can see but never have to use. It opens only when
// they press its button, never covers the page on a computer, and everything it does (a search, a
// link, a note) also works without it.

export type AssistantInfo = {
  who: string;                 // keeps one person's chat apart from another's on a shared device
  words: Record<"title" | "who" | "hello" | "placeholder" | "privacy" | "practice" | "chip" | "pill" | "detail" | "detailSub" | "trouble" | "sent" | "tip" | "top", string>;
  practice: boolean;
  phone: string;
  agent: string;
  starters: string[];
  page: "homes" | "listing" | "deal" | "answers";
  canSend: boolean;
  deal?: string;               // the sale or purchase on screen
  as?: string;                 // the agent viewing this client's page
  visit: string;               // when they signed in, so a new sign-in starts fresh
  tip: boolean;                // first visit to this page: show the small note once
  sparkle: boolean;            // they haven't used it yet
  replay: boolean;             // the agent's look, or the test site: always as if new
};
type Turn = { role: "user" | "assistant"; text: string; search?: SearchShown; draft?: Draft & { sent?: boolean }; sources?: { n: number; label: string; href: string }[]; notes?: string[]; failed?: boolean };

const BUBBLE = "M4 10.6 12 4l8 6.6V18a1.5 1.5 0 0 1-1.5 1.5H12L8 22.6v-3.1H5.5A1.5 1.5 0 0 1 4 18z M9 13h6";
export const AskIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BUBBLE} /></svg>
);

// A few seconds of twinkle on a button they haven't tried: once per visit for each spot, never again
// after their first question, and not at all where the device asks for less motion (see the CSS).
const visit = (k: string, set?: boolean) => { try { if (set) sessionStorage.setItem(k, "1"); return !!sessionStorage.getItem(k); } catch { return false; } };
export function useTwinkle(info: AssistantInfo | null | undefined, spot: string): boolean {
  const [on, setOn] = useState(false);
  const who = info && `${info.who}:${info.visit}`, go = !!info?.sparkle, replay = !!info?.replay;
  useEffect(() => {
    if (!who || !go || (!replay && (visit(`twinkle:used:${who}`) || visit(`twinkle:${spot}:${who}`)))) return;
    setOn(true);
    const end = setTimeout(() => { setOn(false); visit(`twinkle:${spot}:${who}`, true); }, 7000);
    return () => clearTimeout(end);
  }, [who, go, replay, spot]);
  return on;
}
export const Twinkle = () => (
  <span className="as-tw" aria-hidden="true"><i className="as-shine" />{[1, 2, 3].map((n) => <svg key={n} viewBox="0 0 10 10"><path d="M5 0c.4 3 2 4.6 5 5-3 .4-4.6 2-5 5-.4-3-2-4.6-5-5 3-.4 4.6-2 5-5z" /></svg>)}</span>
);

// The one-time note under the assistant's button. It sits in the page (it pushes the rest down a
// little) so it can't cover anything. Closing it, or opening the assistant, puts it away for good.
export function AssistantTip({ info, onClose }: { info: AssistantInfo; onClose: () => void }) {
  const { page, replay } = info;
  useEffect(() => { if (!replay) fetch("/api/assistant/shown", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ page }) }).catch(() => undefined); }, [page, replay]);
  return <div className="as-tip" role="note"><span>{info.words.tip}</span><button type="button" aria-label="Close this note" onClick={onClose}>×</button></div>;
}

const load = (key: string): Turn[] => { try { const v = JSON.parse(sessionStorage.getItem(key) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };

type PanelProps = {
  info: AssistantInfo; open: boolean; onClose: () => void;
  query?: string; total?: number;                     // the search on screen right now (Homes only)
  onSearch?: (query: string) => void;                 // sets the filters on screen (Homes only)
  home?: string;                                      // the home being looked at
  theme?: string;
  first?: { q: string; n: number } | null;            // a question they tapped on the page
};

export function AssistantPanel({ info, open, onClose, query, total, onSearch, home, theme, first }: PanelProps) {
  const key = `ask:${info.who}`;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [ready, setReady] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [doing, setDoing] = useState("");
  const ctl = useRef<AbortController | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const live = useRef({ query, total, turns });
  live.current = { query, total, turns };
  const back = useRef<HTMLElement | null>(null);

  // The chat lives in this browser tab only. Anyone else's chat left in it is cleared.
  useEffect(() => {
    try { for (const k of Object.keys(sessionStorage)) if (k.startsWith("ask:") && k !== key) sessionStorage.removeItem(k); } catch { /* storage off */ }
    setTurns(load(key)); setReady(true);
    return () => ctl.current?.abort();
  }, [key]);
  useEffect(() => { if (ready && !busy) try { sessionStorage.setItem(key, JSON.stringify(turns.slice(-30))); } catch { /* storage full or off */ } }, [turns, busy, ready, key]);

  // Focus goes in when it opens and back to the button when it closes. Escape closes it.
  useEffect(() => {
    if (!open) return;
    back.current = document.activeElement as HTMLElement | null;
    if (window.matchMedia("(hover:hover)").matches) box.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    const phone = window.matchMedia("(max-width:899px)").matches;
    if (phone) document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); if (phone) document.body.style.overflow = ""; back.current?.focus?.(); };
  }, [open, onClose]);
  // Keeps the newest question at the top with its answer below, so nobody lands at the end of an answer.
  const settled = useRef(false);
  useEffect(() => {
    if (!open) { settled.current = false; return; }
    if (settled.current && !busy) return;
    settled.current = ready;
    const l = log.current, asked = l?.querySelectorAll(".as-you"), q = asked?.[asked.length - 1];
    if (l && q) l.scrollTop += q.getBoundingClientRect().top - l.getBoundingClientRect().top - 12;
  }, [turns, doing, open, busy, ready]);
  useEffect(() => { const b = box.current; if (b) { b.style.height = "auto"; b.style.height = `${Math.min(b.scrollHeight, 132)}px`; } }, [text, open]);

  const patch = useCallback((f: (t: Turn) => Turn) => setTurns((all) => all.map((t, i) => (i === all.length - 1 ? f(t) : t))), []);

  async function send(raw: string) {
    const message = raw.trim();
    if (!message || busy) return;
    const before = live.current.turns;
    setText(""); setBusy(true); setDoing("Thinking");
    setTurns([...before, { role: "user", text: message }, { role: "assistant", text: "" }]);
    visit(`twinkle:used:${info.who}:${info.visit}`, true);
    const ac = new AbortController(); ctl.current = ac;
    const last = [...before].reverse().find((t) => t.search)?.search;
    try {
      const res = await fetch("/api/assistant", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: ac.signal,
        body: JSON.stringify({
          message, page: info.page, home, deal: info.deal, as: info.as, query: live.current.query ?? last?.query ?? "", total: live.current.total ?? last?.total, shown: last?.homes.map((h) => h.listing_key),
          history: before.filter((t) => !t.failed && t.text).map((t) => ({ role: t.role, text: t.text.replace(/ \[\d+\]/g, "") })),
        }),
      });
      if (!res.ok || !res.body) {
        const out = await res.json().catch(() => null);
        patch((t) => ({ ...t, text: out?.error ?? info.words.trouble, failed: true }));
      } else {
        const reader = res.body.getReader(), dec = new TextDecoder();
        let held = "", finished = false;
        const take = (e: Event) => {
          if (e.t === "text") { setDoing(""); patch((t) => ({ ...t, text: t.text + e.v })); }
          else if (e.t === "reset") patch((t) => ({ ...t, text: "" }));
          else if (e.t === "doing") setDoing(e.v);
          else if (e.t === "search") { patch((t) => ({ ...t, search: e.v })); onSearch?.(e.v.query); }
          else if (e.t === "draft") patch((t) => ({ ...t, draft: e.v }));
          else if (e.t === "done") { finished = true; patch((t) => ({ ...t, text: e.text, sources: e.sources, notes: e.notes })); }
          else if (e.t === "error") { finished = true; patch((t) => ({ ...t, text: e.v, failed: true })); }
        };
        for (;;) {
          const { done, value } = await reader.read();
          held += dec.decode(value, { stream: !done });
          const lines = held.split("\n"); held = lines.pop() ?? "";
          for (const l of lines) if (l) take(JSON.parse(l) as Event);
          if (done) break;
        }
        if (!finished) patch((t) => ({ ...t, text: info.words.trouble, failed: true }));
      }
    } catch {
      patch((t) => (ac.signal.aborted ? { ...t, text: t.text || "Stopped.", failed: true } : { ...t, text: info.words.trouble, failed: true }));
    }
    setBusy(false); setDoing("");
  }

  // A question tapped on the page is asked once the panel is up.
  const asked = useRef(0);
  useEffect(() => {
    if (!open || !ready || !first || asked.current === first.n) return;
    asked.current = first.n;
    void send(first.q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ready, first]);

  if (!open) return null;
  return (
    <>
      <div className="as-scrim" onClick={onClose} />
      <section className={`as-panel as-${info.page}`} role="dialog" aria-label={info.words.title} data-theme={theme}>
        <header className="as-head">
          <span className="as-ic"><AskIcon /></span>
          <div><h2>{info.words.title}</h2><p>{info.words.who}</p></div>
          {turns.length > 0 && <button type="button" className="as-new" onClick={() => { ctl.current?.abort(); setTurns([]); }}>Clear</button>}
          <button type="button" className="as-x" aria-label="Close the assistant" onClick={onClose}>×</button>
        </header>
        <div className="as-log" ref={log} aria-live="polite" aria-busy={busy}>
          {info.practice && <p className="as-practice">{info.words.practice}</p>}
          {!turns.length && (
            <div className="as-hello">
              <p>{info.words.hello}</p>
              <div className="as-starters">{info.starters.map((s) => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}</div>
              <p className="as-fine">{info.words.privacy}</p>
            </div>
          )}
          {turns.map((t, i) => (t.role === "user"
            ? <p key={i} className="as-you">{t.text}</p>
            : (
              <div key={i} className={`as-reply${t.failed ? " failed" : ""}`}>
                {t.text && <Words text={t.text} sources={t.sources} />}
                {i === turns.length - 1 && doing && <p className="as-doing"><i aria-hidden="true" />{doing}…</p>}
                {t.search && <Found s={t.search} info={info} here={!!onSearch} current={query} onApply={onSearch} onClose={onClose} />}
                {t.draft && <Note d={t.draft} info={info} onSent={() => setTurns((all) => all.map((x, j) => (j === i && x.draft ? { ...x, draft: { ...x.draft, sent: true } } : x)))} />}
                {!!t.sources?.length && <div className="as-src" aria-label="Where this came from">{t.sources.map((s) => (
                  s.href.startsWith("/api/") ? <a key={s.n} href={s.href} target="_blank" rel="noopener noreferrer"><b>{s.n}</b>{s.label}</a> : <Link key={s.n} href={s.href} onClick={() => { if (window.matchMedia("(max-width:899px)").matches) onClose(); }}><b>{s.n}</b>{s.label}</Link>
                ))}</div>}
                {t.notes?.map((n) => <p key={n} className="as-note">{n}</p>)}
              </div>
            )))}
        </div>
        <form className="as-ask" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <textarea ref={box} rows={1} value={text} maxLength={700} enterKeyHint="send" placeholder={info.words.placeholder} aria-label={info.words.placeholder}
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
          {busy
            ? <button type="button" className="as-go" aria-label="Stop" onClick={() => ctl.current?.abort()}><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect width="14" height="14" rx="3" fill="currentColor" /></svg></button>
            : <button type="submit" className="as-go" aria-label="Send" disabled={!text.trim()}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20V5M5.5 11.5 12 5l6.5 6.5" /></svg></button>}
        </form>
      </section>
    </>
  );
}

// Plain paragraphs and short lists, with [1] turned into a small link to where the fact came from.
function Words({ text, sources }: { text: string; sources?: Turn["sources"] }) {
  const inline = (s: string) => s.split(/(\[\d+\]|\*\*[^*]+\*\*)/).map((part, i) => {
    const m = part.match(/^\[(\d+)\]$/), src = m && sources?.find((x) => x.n === Number(m[1]));
    if (src) return <a key={i} className="as-n" href={src.href} aria-label={`Source: ${src.label}`} {...(src.href.startsWith("/api/") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{src.n}</a>;
    return part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <b key={i}>{part.slice(2, -2)}</b> : part;
  });
  const out: React.ReactNode[] = []; let items: string[] = [];
  const flush = () => { if (items.length) { out.push(<ul key={out.length}>{items.map((x, i) => <li key={i}>{inline(x)}</li>)}</ul>); items = []; } };
  for (const l of text.split("\n")) { const m = l.match(/^\s*[-•]\s+(.*)/); if (m) items.push(m[1]); else { flush(); if (l.trim()) out.push(<p key={out.length}>{inline(l)}</p>); } }
  flush();
  return <>{out}</>;
}

// What a search turned up: the search in words, a few homes, and the way to all of them.
function Found({ s, info, here, current, onApply, onClose }: { s: SearchShown; info: AssistantInfo; here: boolean; current?: string; onApply?: (q: string) => void; onClose: () => void }) {
  const [saved, setSaved] = useState<"" | "saving" | "yes" | "no">("");
  const all = `/homes${s.query ? `?${s.query}` : ""}`;
  const count = `${s.total.toLocaleString()} ${s.total === 1 ? "home" : "homes"}`;
  return (
    <div className="as-found">
      <div className="as-found-h"><b>{count}</b><span>{s.label}</span></div>
      {s.homes.slice(0, 3).map((h) => (
        <Link key={h.listing_key} href={`/homes/${encodeURIComponent(h.listing_key)}`} className="as-home" prefetch={false}>
          {h.primary_photo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={h.primary_photo_url} alt="" loading="lazy" /> : <span className="as-nophoto" aria-hidden="true" />}
          <span className="as-home-t">
            <b>{money(h.list_price)}{h.source === "sample" && <em>Sample</em>}</b>
            <span>{h.home_type === "land" ? `${h.lot_size_acres ?? "—"} acres` : `${h.bedrooms_total ?? "—"} bd · ${h.bathrooms_total_integer ?? "—"} ba${h.living_area ? ` · ${Number(h.living_area).toLocaleString()} sq ft` : ""}`}</span>
            <span>{shownAddr(h)}</span>
            {h.source !== "sample" && h.list_office_name && <small>Listing courtesy of {h.list_office_name}</small>}
          </span>
        </Link>
      ))}
      <div className="as-acts">
        {!here && s.total > 0 && <Link href={all} className="as-btn">See {s.total === 1 ? "it" : `all ${s.total.toLocaleString()}`} on the map</Link>}
        {here && s.query !== current && <button type="button" className="as-btn2" onClick={() => onApply?.(s.query)}>Use this search again</button>}
        {here && s.query === current && s.total > 0 && <button type="button" className="as-btn as-phone" onClick={onClose}>Show {count}</button>}
        {info.canSend && s.query && (
          <button type="button" className="as-btn2" disabled={saved === "saving" || saved === "yes"} onClick={async () => { setSaved("saving"); setSaved((await saveSearch(s.query).catch(() => null)) ? "yes" : "no"); }}>
            {saved === "yes" ? "Search saved" : saved === "no" ? "Try saving again" : "Save search"}
          </button>
        )}
      </div>
    </div>
  );
}

// A note to the agent, ready to change and send. Nothing goes until they press Send.
function Note({ d, info, onSent }: { d: Draft & { sent?: boolean }; info: AssistantInfo; onSent: () => void }) {
  const [body, setBody] = useState(d.body);
  const [state, setState] = useState<"" | "sending" | string>("");
  if (d.sent) return <p className="as-sent">✓ {info.words.sent}</p>;
  const sms = `sms:+1${info.phone.replace(/\D/g, "").slice(-10)}?&body=${encodeURIComponent(d.address ? `${d.address}: ${body}` : body)}`;
  return (
    <div className="as-draft">
      <label>Note to {info.agent}{d.address ? ` about ${d.address}` : ""}<textarea value={body} maxLength={900} rows={3} onChange={(e) => setBody(e.target.value)} /></label>
      {state && state !== "sending" && <p className="err" role="alert">{state}</p>}
      <div className="as-acts">
        {info.canSend && <button type="button" className="as-btn" disabled={state === "sending" || !body.trim()} onClick={async () => {
          setState("sending");
          const out = await askZack(d.listingKey, d.kind, body).catch(() => ({ error: info.words.trouble }));
          if ("error" in out) setState(out.error); else onSent();
        }}>{state === "sending" ? "Sending…" : `Send to ${info.agent}`}</button>}
        {!info.canSend && info.page === "deal" && <span className="as-fine">Clients get a Send button here.</span>}
        <a className="as-btn2" href={sms}>Text it instead</a>
      </div>
    </div>
  );
}

// The button and panel for every screen except Homes (which has its own spot in the filter row).
export function Assistant({ info, look = "pill", home, theme }: { info: AssistantInfo; look?: "pill" | "card"; home?: string; theme?: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const twinkle = useTwinkle(info, look);
  return (
    <>
      {look === "card"
        ? <button type="button" className="as-card" onClick={() => setOpen(true)} aria-haspopup="dialog"><span className="as-ic">{twinkle && <Twinkle />}<AskIcon /></span><span><b>{info.words.detail}</b><span>{info.words.detailSub}</span></span><span className="as-card-go" aria-hidden="true">›</span></button>
        : <button type="button" className="as-pill" onClick={() => setOpen(true)} aria-haspopup="dialog" hidden={open}>{twinkle && <Twinkle />}<AskIcon size={19} />{info.words.pill}</button>}
      <AssistantPanel info={info} open={open} onClose={close} home={home} theme={theme} />
    </>
  );
}

// Its place on the client's home page: right under the greeting, the same dark button as on Homes,
// with questions that fit their deal beside it (swipe on a phone). The floating button takes over
// once this one is scrolled away, so there's only ever one on screen.
export function AssistantTop({ info }: { info: AssistantInfo }) {
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState<{ q: string; n: number } | null>(null);
  const [tip, setTip] = useState(info.tip);
  const [inView, setInView] = useState(true);
  const row = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const twinkle = useTwinkle(info, "deal");
  const start = () => { setTip(false); setOpen(true); };
  useEffect(() => {
    if (!row.current) return;
    const o = new IntersectionObserver(([e]) => setInView(e.isIntersecting));
    o.observe(row.current);
    return () => o.disconnect();
  }, []);
  return (
    <div className="as-top">
      <div className="as-row" ref={row} role="group" aria-label={info.words.title}>
        <button type="button" className="as-chip" aria-haspopup="dialog" onClick={start}>{twinkle && !open && <Twinkle />}<AskIcon size={18} />{info.words.top}</button>
        {info.starters.map((q) => <button key={q} type="button" className="as-q" aria-haspopup="dialog" onClick={() => { setFirst((f) => ({ q, n: (f?.n ?? 0) + 1 })); start(); }}>{q}</button>)}
      </div>
      {tip && <AssistantTip info={info} onClose={() => setTip(false)} />}
      <button type="button" className="as-pill" onClick={start} aria-haspopup="dialog" hidden={open || inView}><AskIcon size={19} />{info.words.pill}</button>
      <AssistantPanel info={info} open={open} onClose={close} first={first} />
    </div>
  );
}
