"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

const INTERESTS: { key: string; label: string }[] = [
  { key: "buying", label: "Buying" },
  { key: "selling", label: "Selling" },
  { key: "other", label: "Just looking" },
];
type Mode = "email" | "phone";

// "Create your free account": anyone who finds the page can make one with a 6-digit code.
// Email is the default (texts cost money and wait on carrier approval); a mobile number works too.
// After the code, /welcome files them as a Lead for Zack and opens home search.
export default function CreateAccount({ onBack, email: email0 = "", phone: phone0 = "" }: { onBack: () => void; email?: string; phone?: string }) {
  const openedAt = useRef(Date.now());
  const [mode, setMode] = useState<Mode>(phone0 && !email0 ? "phone" : "email");
  const [f, setF] = useState({ name: "", email: email0, phone: phone0, interest: "", website: "" });
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [wait, setWait] = useState(0);
  const codeBox = useRef<HTMLInputElement>(null);
  const sb = supabaseBrowser();

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const digits = f.phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  const mail = f.email.trim().toLowerCase();

  async function send(again = false) {
    setErr(""); setNote("");
    if (!f.name.trim()) return setErr("Please add your name.");
    if (mode === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return setErr("Enter your email address.");
    if (mode === "phone" && digits.length !== 10) return setErr("Enter your 10-digit mobile number.");
    if (!f.interest) return setErr("Please pick what brings you here.");
    setBusy(true);
    const res = await fetch("/api/sign-up/start", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: f.name, interest: f.interest, website: f.website, openedAt: openedAt.current, ...(mode === "phone" ? { phone: `+1${digits}` } : { email: mail }) }),
    }).catch(() => null);
    setBusy(false);
    if (!res) return setErr("We couldn't reach the server. Check your connection and try again.");
    if (!res.ok) { const out = await res.json().catch(() => ({})); return setErr(out.error ?? "Try again in a minute."); }
    setSent(true);
    setWait(30);
    if (again) { setNote("A new code is on its way. Use the newest one."); setCode(""); codeBox.current?.focus(); }
  }

  async function verify(value = code) {
    setErr("");
    if (value.length < 6) return;
    setBusy(true);
    const { error } = mode === "phone"
      ? await sb.auth.verifyOtp({ phone: `+1${digits}`, token: value, type: "sms" })
      : await sb.auth.verifyOtp({ email: mail, token: value, type: "email" });
    if (!error) { setDone(true); window.location.href = "/welcome"; return; }
    setBusy(false);
    const why = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
    setErr(why.includes("expired") ? "That code has expired. Tap Send a new code."
      : why.includes("rate") || error.status === 429 ? "Too many tries for now. Wait a minute, then try again."
      : `That code doesn't match. Check the newest ${mode === "phone" ? "text" : "email"} and try again.`);
    setCode("");
    codeBox.current?.focus();
  }

  return (
    <section className="p-card p-join">
      <form onSubmit={(e) => { e.preventDefault(); if (sent) verify(); else send(); }} noValidate>
        {!sent ? (<>
          <h2>Create your free account</h2>
          <p className="p-sub">Search every home for sale around Huntsville and Madison, save favorites and get Zack&rsquo;s help when you&rsquo;re ready. No password, just a code.</p>
          <label>Your name<input value={f.name} onChange={set("name")} autoComplete="name" autoFocus /></label>
          <div className="p-seg" role="tablist" aria-label="Get your code by">
            <button type="button" role="tab" aria-selected={mode === "email"} className={mode === "email" ? "on" : ""} onClick={() => { setMode("email"); setErr(""); }}>Email</button>
            <button type="button" role="tab" aria-selected={mode === "phone"} className={mode === "phone" ? "on" : ""} onClick={() => { setMode("phone"); setErr(""); }}>Mobile number</button>
          </div>
          {mode === "email"
            ? <label className="p-field"><span className="sr-only">Email</span><input type="email" inputMode="email" autoComplete="email" value={f.email} onChange={set("email")} placeholder="you@example.com" /></label>
            : <label className="p-field"><span className="sr-only">Mobile number</span><input type="tel" inputMode="tel" autoComplete="tel-national" value={f.phone} onChange={set("phone")} placeholder="Your US mobile number" /></label>}
          <fieldset className="p-choice">
            <legend>What brings you here?</legend>
            {INTERESTS.map((i) => (
              <label key={i.key} className={f.interest === i.key ? "on" : ""}>
                <input type="radio" name="interest" value={i.key} checked={f.interest === i.key} onChange={() => setF({ ...f, interest: i.key })} />
                {i.label}
              </label>
            ))}
          </fieldset>
          {/* Hidden from people; bots fill it in. */}
          <div className="p-hp" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label></div>
          {err && <p className="err p-err" role="alert">{err}</p>}
          <button disabled={busy}>{busy ? "Sending…" : mode === "phone" ? "Text me a code" : "Email me a code"}</button>
          <p className="p-fine">{mode === "phone" ? "One text with your code. Message and data rates may apply. " : ""}By creating an account you agree to the <a href="/terms">terms</a> and <a href="/privacy">privacy policy</a>.</p>
        </>) : (<>
          <h2>{mode === "phone" ? "Check your texts" : "Check your email"}</h2>
          <p className="p-sub">We sent a 6-digit code to {mode === "phone" ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : mail}.{mode === "email" ? " It can take a minute, and it may land in spam." : ""}</p>
          <label className="p-field"><span className="sr-only">6-digit code</span>
            <input ref={codeBox} className="p-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} value={code} autoFocus placeholder="••••••"
              onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); setErr(""); if (v.length === 6) verify(v); }} />
          </label>
          {err && <p className="err p-err" role="alert">{err}</p>}
          {note && !err && <p className="p-sub p-note-ok" role="status">{note}</p>}
          <button disabled={busy || code.length < 6}>{done ? "Setting up your account…" : busy ? "Checking…" : "Create account"}</button>
          <div className="p-row p-small">
            <button type="button" className="link" onClick={() => { setSent(false); setCode(""); setErr(""); setNote(""); }}>{mode === "phone" ? "Use a different number" : "Use a different email"}</button>
            <button type="button" className="link" disabled={busy || wait > 0} onClick={() => send(true)}>{wait > 0 ? `New code in 0:${String(wait).padStart(2, "0")}` : "Send a new code"}</button>
          </div>
        </>)}
        <div className="p-row p-small"><button type="button" className="link" onClick={onBack}>Back to sign in</button></div>
      </form>
    </section>
  );
}
