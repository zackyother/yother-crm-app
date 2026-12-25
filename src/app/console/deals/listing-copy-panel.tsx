"use client";
import { useEffect, useMemo, useState } from "react";
import CopyButton from "../reports/copy-button";
import { listingApproved, lookTwice, MAX_COPY, type ListingCopy } from "@/lib/listing-copy";
import { showCentral } from "@/lib/time";
import { sendListingCopy } from "./listing-copy-actions";

type T = { note: string; words: string; swap: string };
type Draft = { text: string; tips: T[] };
const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const blank: T = { note: "", words: "", swap: "" };

// The agent's side of the listing description: where it stands, a box to write in, suggestions the
// seller can tap, and the ask for the final okay. Unsent wording stays in this browser.
export function ListingCopyPanel({ dealId, copy, price, starter, open }: { dealId: string; copy: ListingCopy; price: number | null; starter: string; open: boolean }) {
  const key = `listing-copy-${dealId}`;
  const base = useMemo<Draft>(() => ({ text: copy.approved?.text ?? copy.agent?.text ?? copy.sent?.text ?? "", tips: (copy.agent?.tips ?? []).map(({ note, words, swap }) => ({ note, words, swap })) }), [copy]);
  const [d, setD] = useState<Draft>(base);
  const [kept, setKept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      const x = raw ? (JSON.parse(raw) as Draft) : null;
      if (x && typeof x.text === "string" && Array.isArray(x.tips)) { setD(x); setKept(true); }
    } catch {}
  }, [key]);
  const change = (next: Draft) => { setD(next); setKept(true); setMsg(""); try { localStorage.setItem(key, JSON.stringify(next)); } catch {} };
  const forget = () => { setKept(false); try { localStorage.removeItem(key); } catch {} };
  const tip = (i: number, k: keyof T, v: string) => change({ ...d, tips: d.tips.map((t, j) => (j === i ? { ...t, [k]: v } : t)) });
  const look = lookTwice([d.text, ...d.tips.map((t) => t.words)].join(" \n "));
  const half = d.tips.some((t) => !!t.note.trim() !== !!t.words.trim());

  async function run(action: "version" | "ask" | "unask") {
    setBusy(true); setMsg("");
    const out = await sendListingCopy(dealId, action, action === "version" ? d.text : undefined, action === "version" ? d.tips : undefined).catch(() => ({ error: "That didn't go through. Try again." }));
    setBusy(false);
    if ("error" in out) return setMsg(out.error);
    if (action === "version") forget();
    setMsg(action === "version" ? "On their page now, waiting for their okay." : action === "ask" ? "They can approve the listing on their page now." : "Taken back.");
  }

  const ok = listingApproved(copy, price);
  const theirs = copy.draft?.text && !copy.agent ? copy.draft : copy.sent;
  const states: { on: boolean; text: string }[] = [
    { on: !!copy.agent, text: copy.agent ? `You sent a description ${showCentral(copy.agent.at)}${copy.draft ? ". They've started changing it, and a new version from you replaces their changes" : ""}` : theirs ? `They ${copy.sent ? "sent you" : "started"} a draft ${showCentral(theirs.at)}` : "No description sent yet" },
    { on: !!copy.approved, text: copy.approved ? `They approved it ${showCentral(copy.approved.at)}${copy.approved.changed ? ", with their own changes" : ""}` : "They approve the description" },
    { on: ok, text: ok ? `They approved the listing at ${money(copy.listing!.price)}, ${showCentral(copy.listing!.at)}` : copy.listing && price != null ? `They approved ${money(copy.listing.price)}, but the price is now ${money(price)}. Their page asks again.` : copy.ask ? `Waiting for them to approve the listing (asked ${showCentral(copy.ask.at)})` : "They approve the listing" },
  ];
  const seen = <a href={`/deal/description?deal=${dealId}`} target="_blank" rel="noopener">See what they see</a>;

  return (
    <div className="lcp">
      <h3>Listing description and approval <span className="muted">· nothing is texted, it shows on their page</span></h3>
      <ul className="lcp-state">{states.map((s, i) => <li key={i}><span className={`lcp-dot${s.on ? " on" : ""}`} aria-hidden="true" /><span>{s.text}</span></li>)}</ul>

      {copy.approved && (<>
        <div className="lcp-quote">{copy.approved.text}</div>
        <p className="inline-actions"><span className="muted">The wording they approved, for the MLS.</span> <CopyButton text={copy.approved.text} /></p>
      </>)}
      {!copy.approved && copy.sent && <details><summary>Read their draft</summary><div className="lcp-quote">{copy.sent.text}</div></details>}

      {open && copy.approved && !ok && (
        <div className="inline-actions">
          {copy.ask ? <button type="button" className="link" disabled={busy} onClick={() => run("unask")}>Take back the ask</button>
            : <button type="button" disabled={busy || price == null} onClick={() => run("ask")}>Ask them to approve the listing{price != null ? ` at ${money(price)}` : ""}</button>}
          {price == null && <span className="muted">Set the price above first.</span>}
          <a href={`/deal/approve?deal=${dealId}`} target="_blank" rel="noopener">See what they see</a>
        </div>
      )}

      {open && (
        <details open={!copy.approved || kept}>
          <summary>{copy.approved ? "Send a new version" : copy.agent ? "Change what you sent" : "Write their description"}</summary>
          {copy.approved && <p className="muted">A new version clears their approval, and they approve it again.</p>}
          <label>Description<textarea value={d.text} maxLength={MAX_COPY} rows={6} onChange={(e) => change({ ...d, text: e.target.value })} placeholder="What buyers will read" /></label>
          <p className="muted">{d.text.length.toLocaleString("en-US")} characters{kept ? " · kept in this browser until you send it" : ""}
            {!d.text.trim() && starter && <> · <button type="button" className="link" onClick={() => change({ ...d, text: starter })}>Start from their questionnaire</button></>}
            {!!theirs?.text && theirs.text !== d.text && <> · <button type="button" className="link" onClick={() => change({ ...d, text: theirs.text })}>Use their draft</button></>}
            {" "}· {seen}</p>
          {look.length > 0 && <div className="lcp-look"><b>Worth a second look before it goes public</b><ul>{look.map((l) => <li key={l.words}>&ldquo;{l.words}&rdquo; {l.why}</li>)}</ul></div>}
          <h4>Suggestions they can tap <span className="muted">· optional</span></h4>
          {d.tips.map((t, i) => (
            <div key={i} className="lcp-tip">
              <label>What they read<input value={t.note} maxLength={200} onChange={(e) => tip(i, "note", e.target.value)} placeholder="Mention the 2-car garage" /></label>
              <label>Words it adds<input value={t.words} maxLength={400} onChange={(e) => tip(i, "words", e.target.value)} placeholder="Two-car garage with room for storage." /></label>
              <label>In place of (optional)<input value={t.swap} maxLength={200} onChange={(e) => tip(i, "swap", e.target.value)} placeholder="big garage" /></label>
              <button type="button" className="link" onClick={() => change({ ...d, tips: d.tips.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          ))}
          {d.tips.length < 6 && <button type="button" className="link" onClick={() => change({ ...d, tips: [...d.tips, blank] })}>Add a suggestion</button>}
          {half && <p className="muted">Each suggestion needs both what they read and the words it adds. Unfinished ones aren&rsquo;t sent.</p>}
          <div className="inline-actions"><button type="button" disabled={busy || !d.text.trim()} onClick={() => run("version")}>{busy ? "Sending…" : copy.agent ? "Send the new version" : "Send for their approval"}</button></div>
        </details>
      )}
      <p role="status" className="muted">{msg}</p>
    </div>
  );
}
