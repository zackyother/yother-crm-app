"use client";
import { useState } from "react";
import { CONSENT_TEXT } from "@/lib/consent";
import { contactCardOn } from "@/lib/staging";
import LegalFooter from "@/components/legal-footer";

function pretty(e164: string) {
  const d = e164.replace(/\D/g, "").slice(-10);
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

// Public page where a client agrees to get texts from Zack. Nobody is opted in until they reply YES.
export default function TextSignup() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [agree, setAgree] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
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
    if (!res.ok) setErr(out.error ?? "Something went wrong. Please try again."); else setDone(e164);
  }

  return (
    <main className="wrap narrow legal">
      <p className="brand">Zack Yother <span>· Capstone Realty</span></p>
      {done ? (
        <section className="legal-done" role="status">
          <h1>Check your texts</h1>
          <p>Thanks, {name.trim().split(" ")[0]}. We&rsquo;re texting <b>{pretty(done)}</b> from Zack Yother to confirm.</p>
          <p><b>Reply YES to that text to finish signing up.</b> You won&rsquo;t get any other texts from us until you reply YES.</p>
          {contactCardOn() && <a className="legal-btn legal-save" href="/zack.vcf">Save Zack&rsquo;s contact</a>}
          <p className="muted">Message frequency varies. Message and data rates may apply. Reply HELP for help or STOP to opt out at any time.</p>
        </section>
      ) : (
        <form onSubmit={submit} noValidate>
          <h1>Get updates by text</h1>
          <p className="muted">Texts from Zack Yother about your home purchase or sale: sign-in codes for your client page, updates on showings, offers and closing dates, and answers to your questions.</p>
          <label>Your name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
          <label>Mobile number<input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="256-555-0100" autoComplete="tel" /></label>
          <label className="check legal-consent">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>{CONSENT_TEXT} See the <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms &amp; Conditions</a>.</span>
          </label>
          <button type="submit" disabled={busy} className="legal-btn">{busy ? "Signing you up…" : "Sign me up"}</button>
          {err && <p className="err" role="alert">{err}</p>}
          <p className="muted small-note">After you sign up, we&rsquo;ll send one text asking you to reply YES. You&rsquo;re only signed up once you reply YES.</p>
        </form>
      )}
      <LegalFooter />
    </main>
  );
}
