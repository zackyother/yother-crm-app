"use client";

import { useEffect, useState } from "react";
import type { Reminder, Season } from "@/lib/hub";
import { SEASONS, SEASON_TASKS } from "@/lib/hub";
import { Icon, ICON } from "./card-bits";

// The RE Dashboard's tap-able parts. "Mark done", "Later" and the seasonal ticks are kept on the
// client's own phone (localStorage), not in the database: they're private to-dos, nothing Zack
// needs to see, and nothing is lost if they switch phones except a few ticks.

const KEY = "yz-hub-v1";
const FIRST = 4; // reminders shown before "See all"
type Store = Record<string, string>;
export const loadTicks = (): Store => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const CHANGED = "yz-hub-changed";
export const saveTicks = (s: Store) => { try { localStorage.setItem(KEY, JSON.stringify(s)); window.dispatchEvent(new Event(CHANGED)); } catch { /* private mode */ } };
const plusDays = (ymd: string, n: number) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export function Reminders({ dealId, items, today, tips, land = false }: { land?: boolean; dealId: string; items: (Reminder & { when: string; month: string; day: string })[]; today: string; tips: Record<string, React.ReactNode> }) {
  const [store, setStore] = useState<Store | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => { setStore(loadTicks()); }, []);
  const k = (r: Reminder) => `${dealId}:${r.id}:${r.date}`;
  const hidden = (r: Reminder) => {
    const v = store?.[k(r)];
    return v === "done" || (!!v && v.startsWith("later:") && v.slice(6) > today);
  };
  const set = (r: Reminder, v: string) => { const next = { ...loadTicks(), [k(r)]: v }; saveTicks(next); setStore(next); };
  const undo = () => { const next = loadTicks(); items.forEach((r) => delete next[k(r)]); saveTicks(next); setStore(next); };
  const shown = items.filter((r) => !hidden(r));
  const doneCount = items.length - shown.length;
  // Collapsed list: the next few by date, but a money-saving one-time deadline (homestead) always makes the cut.
  const key = shown.find((r) => r.tag && shown.indexOf(r) >= FIRST);
  const firstFew = key ? [...shown.slice(0, FIRST - 1), key] : shown.slice(0, FIRST);

  return (
    <section className="p-card hub-rems" aria-labelledby="hub-up-h">
      <div className="p-row"><h2 id="hub-up-h">Coming up</h2><span className="p-sub">{shown.length ? `${shown.length} for your ${land ? "land" : "home"}` : "All caught up"}</span></div>
      {(all ? shown : firstFew).map((r) => (
        <div key={r.id} className="hub-rem">
          <span className="c-tile" aria-hidden="true"><span>{r.month}</span><b>{r.day}</b></span>
          <div className="hub-rem-text">
            <b>{r.label}{r.tip && tips[r.tip]}</b>
            <span className="p-sub">{r.note}</span>
            <span className="hub-rem-meta">
              <span className="hub-when">{r.when}</span>
              {r.tag && <span className="hub-tag">{r.tag}</span>}
            </span>
            <span className="hub-rem-btns">
              <button type="button" className="hub-mini is-main" onClick={() => set(r, "done")}><Icon d={ICON.check} size={15} /> Mark done</button>
              <button type="button" className="hub-mini" onClick={() => set(r, `later:${plusDays(today, 7)}`)}>Remind me later</button>
            </span>
          </div>
        </div>
      ))}
      {!all && shown.length > FIRST && <button type="button" className="hub-all" onClick={() => setAll(true)}>See all {shown.length}</button>}
      {!shown.length && <p className="p-sub hub-caught">Nice work. New reminders show up here as their dates come around.</p>}
      {doneCount > 0 && <button type="button" className="link hub-undo" onClick={undo}>Show {doneCount} hidden</button>}
    </section>
  );
}

// The homestead line in "Your first year". Ticked when they mark it done under "Coming up", and shows
// the date to file by until then.
export function HomesteadLine({ dealId, when, what, by, past, isNext }: { dealId: string; when: string; what: string; by: string; past: boolean; isNext: boolean }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const look = () => setDone(loadTicks()[`${dealId}:homestead:${by}`] === "done");
    look(); window.addEventListener(CHANGED, look);
    return () => window.removeEventListener(CHANGED, look);
  }, [dealId, by]);
  return (
    <li className={done ? "is-done" : isNext ? "is-next" : ""}>
      <span className="c-node">{done && <Icon d={ICON.check} size={13} />}</span>
      <div>
        <span className="c-tl-label"><span><b className="hub-yr-when">{when}</b> · {what}</span>{isNext && !done && <span className="c-now">Up next</span>}</span>
        {!done && <span className="p-sub">{past ? "The date to file was" : "File by"} Dec 31, {by.slice(0, 4)}</span>}
      </div>
    </li>
  );
}

export function Seasonal({ start, year, tips }: { start: Season; year: number; tips: Record<string, React.ReactNode> }) {
  const [season, setSeason] = useState<Season>(start);
  const [store, setStore] = useState<Store>({});
  useEffect(() => { setStore(loadTicks()); }, []);
  const k = (i: number) => `season:${year}:${season}:${i}`;
  const toggle = (i: number) => { const next = loadTicks(); if (next[k(i)]) delete next[k(i)]; else next[k(i)] = "1"; saveTicks(next); setStore(next); };
  const tasks = SEASON_TASKS[season];
  const done = tasks.filter((_, i) => store[k(i)]).length;
  return (
    <section className="p-card hub-season" aria-labelledby="hub-season-h">
      <div className="p-row"><h2 id="hub-season-h">Seasonal upkeep</h2><span className="p-sub">{done} of {tasks.length} done</span></div>
      <div className="hub-seg" role="tablist" aria-label="Season">
        {SEASONS.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={s === season} className={s === season ? "on" : ""} onClick={() => setSeason(s)}>{s}</button>
        ))}
      </div>
      <ul className="hub-checks">
        {tasks.map((t, i) => (
          <li key={t.text}>
            <label>
              <input type="checkbox" checked={!!store[k(i)]} onChange={() => toggle(i)} />
              <span>{t.text}</span>
            </label>
            {t.tip && tips[t.tip]}
          </li>
        ))}
      </ul>
    </section>
  );
}

// "Share Zack with a friend": the phone's own share sheet, or a text the client sends themselves.
// Nothing is sent by the site.
export function ShareZack() {
  const text = "My real estate agent, Zack Yother, made buying and selling easy. If you're thinking about moving, here's how to reach him:";
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}/login`;
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      try { await nav.share({ title: "Zack Yother, real estate", text, url }); return; } catch { return; }
    }
    try { await navigator.clipboard.writeText(`${text} ${url}`); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { window.location.href = `sms:?&body=${encodeURIComponent(`${text} ${url}`)}`; }
  };
  return <button type="button" className="p-btn hub-share" onClick={share}>{copied ? "Link copied" : "Share Zack with a friend"}</button>;
}
