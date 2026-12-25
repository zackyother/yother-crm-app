"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sendReply } from "./actions";
import { messagesMark } from "./watch";

export type Msg = { id: string; d: "in" | "out"; b: string; s: string | null; t: string; at: string | null };
export type Convo = {
  key: string; contactId: string | null; name: string; phone: string | null; unknown: boolean;
  blocked: string | null; draft: { id: string; body: string } | null; msgs: Msg[];
};

const TZ = "America/Chicago";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
const digits = (p: string | null) => (p ?? "").replace(/\D/g, "").slice(-10);
export const prettyPhone = (p: string | null) => { const d = digits(p); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p ?? ""; };
function when(iso: string) {
  const d = day(iso), t = day(new Date().toISOString()), y = day(new Date(Date.now() - 864e5).toISOString());
  if (d === t) return clock(iso);
  if (d === y) return "Yesterday";
  const diff = (new Date(t).getTime() - new Date(d).getTime()) / 864e5;
  return new Date(iso).toLocaleDateString("en-US", diff < 7 ? { weekday: "short", timeZone: TZ } : { month: "short", day: "numeric", timeZone: TZ });
}
function dayLabel(iso: string) {
  const d = day(iso), t = day(new Date().toISOString()), y = day(new Date(Date.now() - 864e5).toISOString());
  return d === t ? "Today" : d === y ? "Yesterday" : new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: TZ });
}
const initials = (c: Convo) => c.unknown ? "?" : c.name.replace(/\(.*?\)|^Sample:\s*/g, "").trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase() || "?";
function statusWord(m: Msg) {
  if (m.d === "in") return "";
  if (m.s === "scheduled") return m.at && new Date(m.at).getTime() > Date.now() + 90_000 ? `Scheduled for ${when(m.at)}` : "Sending…";
  if (m.s === "delivered") return "Delivered";
  if (m.s === "failed" || m.s === "undelivered") return "Not delivered";
  if (m.s === "skipped") return "Not sent";
  if (m.s === "canceled") return "Canceled";
  if (m.s === "test") return "Test only, not sent";
  if (m.s === "queued" || m.s === "sending" || m.s === "accepted") return "Sending…";
  return "Sent";
}
// Rough text-message parts, so a long reply doesn't surprise him on the bill.
const parts = (s: string) => { const n = s.length; return n <= 160 ? 1 : Math.ceil(n / 153); };

const SEEN = "consoleMsgSeen";
const readSeen = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(SEEN) || "{}"); } catch { return {}; } };

export function Conversations({ convos, initial }: { convos: Convo[]; initial: string | null }) {
  const router = useRouter();
  const [sel, setSel] = useState<string | null>(initial);
  const [q, setQ] = useState("");
  const [seen, setSeen] = useState<Record<string, string>>({});
  useEffect(() => setSeen(readSeen()), []);
  // New texts arrive without a reload: every 30 seconds while the tab is open it asks if anything is
  // new, and rereads the list only then (or every 5 minutes, for changes further back).
  useEffect(() => {
    let mark: string | null = null, n = 0;
    const look = async (first = false) => {
      if (document.hidden) return;
      const now = await messagesMark().catch(() => null);
      if (!first && (++n % 10 === 0 || (now && now !== mark))) router.refresh();
      mark = now ?? mark;
    };
    look(true);
    const t = setInterval(look, 30_000);
    return () => clearInterval(t);
  }, [router]);

  const last = (c: Convo) => c.msgs.filter((m) => m.s !== "scheduled" || !m.at || new Date(m.at).getTime() <= Date.now() + 90_000).at(-1) ?? c.msgs.at(-1)!;
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return convos.filter((c) => !needle || [c.name, prettyPhone(c.phone), digits(c.phone), ...c.msgs.map((m) => m.b)].join(" ").toLowerCase().includes(needle));
  }, [convos, q]);
  const cur = convos.find((c) => c.key === sel) ?? null;
  const unread = (c: Convo) => { const l = last(c); return l.d === "in" && (!seen[c.key] || seen[c.key] < l.t) && c.key !== sel; };

  useEffect(() => {
    if (!cur) return;
    const s = { ...readSeen(), [cur.key]: last(cur).t };
    try { localStorage.setItem(SEEN, JSON.stringify(s)); } catch {}
    setSeen(s);
    const u = new URL(window.location.href); u.searchParams.set("c", cur.key); window.history.replaceState(null, "", u);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.key, cur?.msgs.length]);

  const open = (k: string | null) => {
    setSel(k);
    if (!k) { const u = new URL(window.location.href); u.searchParams.delete("c"); window.history.replaceState(null, "", u); }
    if (window.matchMedia("(max-width:899px)").matches) window.scrollTo({ top: 0 });
  };

  return (
    <div className="cv">
      <div className="cv-tools">
        <input type="search" placeholder="Search name, number or text…" aria-label="Search texts" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="muted">{convos.length} conversation{convos.length === 1 ? "" : "s"}</span>
      </div>
      <div className={`cv-wrap${cur ? " reading" : ""}`}>
        <div className="cv-list">
          {!list.length ? <p className="muted cv-pad">{q ? "No conversation matches that search." : "No texts yet. Replies to your texting number show up here."}</p> : (
            <ul>{list.map((c) => {
              const m = last(c), un = unread(c);
              return (
                <li key={c.key}>
                  <button type="button" className={`cv-row${c.key === sel ? " on" : ""}${un ? " un" : ""}`} onClick={() => open(c.key)} aria-current={c.key === sel}>
                    <span className={`cv-av${c.unknown ? " unk" : ""}`} aria-hidden="true">{initials(c)}</span>
                    <span className="cv-mid">
                      <span className="cv-top"><b className="cv-name">{c.name}</b><span className="cv-time">{when(m.t)}</span></span>
                      {c.unknown && <span className="cv-flag">{prettyPhone(c.phone) || "Number not saved"} · not on any contact card</span>}
                      <span className="cv-pre">{c.draft ? <em>Suggested reply ready · </em> : null}{m.d === "out" ? "You: " : ""}{m.b}</span>
                    </span>
                    {un && <span className="cv-dot" aria-label="New reply" />}
                  </button>
                </li>
              );
            })}</ul>
          )}
        </div>
        <div className="cv-thread">
          {cur ? <Thread key={cur.key} c={cur} onBack={() => open(null)} onSent={() => router.refresh()} /> : (
            <div className="cv-empty"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 5.5h15v10.5h-8.5l-4.5 3.5v-3.5h-2z" /></svg><p>Pick a conversation to read it and reply.</p></div>
          )}
        </div>
      </div>
    </div>
  );
}

function Thread({ c, onBack, onSent }: { c: Convo; onBack: () => void; onSent: () => void }) {
  const [text, setText] = useState(c.draft?.body ?? "");
  const [draftId, setDraftId] = useState<string | null>(c.draft?.id ?? null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState<Msg[]>([]);
  const [busy, start] = useTransition();
  const body = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const all = [...c.msgs, ...pending.filter((p) => !c.msgs.some((m) => m.b === p.b && m.d === "out" && m.t >= p.t.slice(0, 16)))];
  useEffect(() => { body.current?.scrollTo({ top: body.current.scrollHeight }); }, [all.length]);
  useEffect(() => { const t = box.current; if (t) { t.style.height = "auto"; const h = t.scrollHeight + 2; t.style.height = Math.min(h, 180) + "px"; t.classList.toggle("tall", h > 180); } }, [text]);

  const send = (sundayOk = false) => start(async () => {
    setNote(null);
    const r = await sendReply(c.contactId!, text, draftId, sundayOk);
    if (r.sunday) {
      if (window.confirm("It's Sunday. You usually don't reach out to clients on Sundays. Send this reply anyway?")) send(true);
      else setNote("Not sent. Your reply is still in the box.");
      return;
    }
    if (r.error) { setNote(r.error); return; }
    setPending((p) => [...p, { id: `p${Date.now()}`, d: "out", b: r.body ?? text, s: r.test ? "test" : "sending", t: new Date().toISOString(), at: null }]);
    setText(""); setDraftId(null);
    if (r.test) setNote("Saved as a test text. The test site never sends real texts.");
    onSent();
  });

  let lastDay = "";
  return (
    <>
      <div className="cv-head">
        <button type="button" className="cv-back" onClick={onBack} aria-label="Back to conversations"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
        <span className={`cv-av${c.unknown ? " unk" : ""}`} aria-hidden="true">{initials(c)}</span>
        <span className="cv-mid"><b className="cv-name">{c.name}</b>
          {c.unknown ? <span className="cv-flag">{prettyPhone(c.phone) || "Number not saved"} · not on any contact card</span> : <span className="muted cv-sub">{prettyPhone(c.phone)}</span>}</span>
        {c.contactId && <a className="cv-card" href={`/console/contacts?id=${c.contactId}`}>Contact card</a>}
      </div>
      <div className="cv-body" ref={body}>
        {all.map((m) => {
          const dl = dayLabel(m.t), sep = dl !== lastDay; lastDay = dl;
          const st = statusWord(m);
          return (
            <div key={m.id}>
              {sep && <div className="cv-day"><span>{dl}</span></div>}
              <div className={`cv-b ${m.d}${m.s === "scheduled" && st.startsWith("Scheduled") ? " sch" : ""}`}>
                <div className="cv-bub">{m.b}</div>
                <div className="cv-meta">{clock(m.t)}{st && <> · <span className={/Not delivered|Not sent/.test(st) ? "cv-bad" : ""}>{st}</span></>}</div>
              </div>
            </div>
          );
        })}
      </div>
      {c.unknown ? (
        <p className="cv-foot muted">This number isn&rsquo;t on a contact card, so you can&rsquo;t reply here yet. Add it to a contact in Contacts and this conversation moves under their name.</p>
      ) : c.blocked ? (
        <p className="cv-foot muted">{c.blocked} You can&rsquo;t reply from here.</p>
      ) : (
        <form className="cv-compose" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !busy) send(); }}>
          {draftId && <span className="cv-sugg">Suggested reply in your words. Edit it or send it as is.</span>}
          <div className="cv-row2">
            <textarea ref={box} value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={640} placeholder={`Text ${c.name.replace(/^Sample:\s*/, "").split(" ")[0]}…`} aria-label="Your reply"
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (text.trim() && !busy) send(); } }} />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Send reply">{busy ? "Sending…" : "Send"}</button>
          </div>
          <span className="cv-count muted">{text.length ? `${text.length}/640 · ${parts(text)} text${parts(text) === 1 ? "" : "s"}` : "Goes from your texting number. They can reply STOP any time."}</span>
          {note && <p className="cv-note" role="status">{note}</p>}
        </form>
      )}
    </>
  );
}
