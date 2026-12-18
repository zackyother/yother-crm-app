"use client";
import { useState } from "react";
import { CONSENT_TEXT } from "@/lib/consent";

// Public page where a client agrees to get texts from Zack.
export default function TextSignup() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [agree, setAgree] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setErr("");
    const d = phone.replace(/\D/g, "");
    const e164 = d.length === 10 ? `+1${d}` : d.length === 11 && d.startsWith("1") ? `+${d}` : null;
    if (!name.trim()) return setErr("Please enter your name.");
    if (!e164) return setErr("Please enter a 10-digit US mobile number.");
    if (!agree) return setErr("Please tick the box to agree to texts.");
    setBusy(true);
    const res = await fetch("/api/text-signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim(), phone: e164 }) });
    const out = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) setErr(out.error ?? "Something went wrong. Please try again."); else setDone(true);
  }

  return (
    <main className="wrap narrow">
      <p className="brand">Zack Yother <span>· Capstone Realty</span></p>
      <h1>Get updates by text</h1>
      {done ? (
        <p>Almost done. We&rsquo;ll text you to confirm. Reply YES to that text to finish signing up. You can reply STOP to any message to opt out.</p>
      ) : (<>
        <p className="muted">Texts about your home purchase or sale, sign-in codes for your client page, and occasional local market updates.</p>
        <label>Your name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
        <label>Mobile number<input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="256-555-0100" autoComplete="tel" /></label>
        <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> <span>{CONSENT_TEXT}</span></label>
        <button onClick={submit} disabled={busy}>Sign me up</button>
        {err && <p className="err">{err}</p>}
        <p className="muted small">See the <a href="/privacy">privacy policy</a> and <a href="/terms">text message terms</a>.</p>
      </>)}
    </main>
  );
}
