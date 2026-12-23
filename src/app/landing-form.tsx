"use client";
import { useEffect, useState } from "react";
import { CONSENT_TEXT } from "@/lib/consent";

// The one sign-up box on the public front door. It uses the same text sign-up as /text-signup
// (same consent words, same "reply YES" text, same 3-a-day cap). When they reply YES, the
// Twilio webhook makes them a Lead (contact_from_text_signup) and texts the link to their page.
export function LandingForm() {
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
    const res = await fetch("/api/text-signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim(), phone: e164 }) }).catch(() => null);
    const out = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res) setErr("We couldn't reach the server. Check your connection and try again.");
    else if (!res.ok) setErr(out.error ?? "Something went wrong. Please try again.");
    else setDone(e164);
  }

  if (done) {
    const d = done.slice(-10);
    return (
      <div className="lp-done" role="status">
        <h3>Check your texts</h3>
        <p>Thanks, {name.trim().split(" ")[0]}. We&rsquo;re texting <b>({d.slice(0, 3)}) {d.slice(3, 6)}-{d.slice(6)}</b> from Zack Yother.</p>
        <p><b>Reply YES to that text.</b> Then we&rsquo;ll text you the link to your page. You won&rsquo;t get any other texts from us until you reply YES.</p>
        <p className="lp-fine">Message frequency varies. Message and data rates may apply. Reply HELP for help or STOP to opt out at any time.</p>
      </div>
    );
  }

  return (
    <form className="lp-form" onSubmit={submit} noValidate>
      <label>Your name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="First and last name" /></label>
      <label>Mobile number<input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="256-555-0100" autoComplete="tel" /></label>
      <label className="check lp-consent">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>{CONSENT_TEXT} See the <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms &amp; Conditions</a>.</span>
      </label>
      {err && <p className="err lp-err" role="alert">{err}</p>}
      <button type="submit" disabled={busy} className="lp-cta">{busy ? "Signing you up…" : "Get my free page"}</button>
      <p className="lp-fine">We&rsquo;ll send one text asking you to reply YES. You&rsquo;re only signed up once you reply YES.</p>
    </form>
  );
}

// Someone who saved the page to their Home Screen before this front door existed opens "/".
// Inside that Home Screen app, go straight to sign-in.
export function AppOpenToSignIn() {
  useEffect(() => {
    try {
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
      if (standalone) window.location.replace("/login");
    } catch { /* ignore */ }
  }, []);
  return null;
}
