"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import ConnectForm from "./connect-form";

type Mode = "phone" | "email";

// One sign-in for Zack and clients: a texted code (or, until texting is approved, an emailed one).
// Everyone sees the same next screen, whether or not their number is on file, so the page never
// says who is a client. If no code comes, "Let's connect" is right there.
export default function SignIn({ next, linkExpired }: { next?: string; linkExpired?: boolean }) {
  const [mode, setMode] = useState<Mode>("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [connect, setConnect] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(linkExpired ? "That sign-in link has expired. Ask for a new code below." : "");
  const [note, setNote] = useState("");
  const sb = supabaseBrowser();

  const digits = phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  const pretty = digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : phone;
  const mail = email.trim().toLowerCase();
  const dest = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  async function send(again = false) {
    setErr(""); setNote("");
    if (mode === "phone" && digits.length !== 10) { setErr("Enter your 10-digit mobile number."); return; }
    if (mode === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { setErr("Enter your email address."); return; }
    setBusy(true);
    const res = await fetch("/api/sign-in/start", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mode === "phone" ? { phone: `+1${digits}`, next: dest } : { email: mail, next: dest }),
    }).catch(() => null);
    setBusy(false);
    if (!res) { setErr("We couldn't reach the server. Check your connection and try again."); return; }
    if (!res.ok) { const out = await res.json().catch(() => ({})); setErr(out.error ?? "Try again in a minute."); return; }
    setSent(true);
    if (again) setNote("If this is on file, a new code is on its way.");
  }

  async function verify(value = code) {
    setErr("");
    if (value.length < 6) return;
    setBusy(true);
    const { error } = mode === "phone"
      ? await sb.auth.verifyOtp({ phone: `+1${digits}`, token: value, type: "sms" })
      : await sb.auth.verifyOtp({ email: mail, token: value, type: "email" });
    setBusy(false);
    if (error) setErr("That code didn't work. Check the newest message and try again."); else window.location.href = dest;
  }

  if (connect) {
    return <ConnectForm phone={mode === "phone" ? phone : ""} email={mode === "email" ? email : ""} onBack={() => setConnect(false)} />;
  }

  const where = mode === "phone" ? pretty : mail;
  return (
    <>
      <section className="p-card">
        <form onSubmit={(e) => { e.preventDefault(); if (sent) verify(); else send(); }}>
          {!sent ? (<>
            <div className="p-seg" role="tablist" aria-label="Sign in with">
              <button type="button" role="tab" aria-selected={mode === "phone"} className={mode === "phone" ? "on" : ""} onClick={() => { setMode("phone"); setErr(""); }}>Mobile number</button>
              <button type="button" role="tab" aria-selected={mode === "email"} className={mode === "email" ? "on" : ""} onClick={() => { setMode("email"); setErr(""); }}>Email</button>
            </div>
            {mode === "phone" ? (
              <label>Mobile number
                <input type="tel" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="256-555-0100" autoFocus />
              </label>
            ) : (
              <label>Email
                <input type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus />
              </label>
            )}
            <button disabled={busy}>{busy ? "Sending…" : mode === "phone" ? "Text me a code" : "Email me a code"}</button>
          </>) : (<>
            <p className="p-body">If {where} is on file for a client page, a 6-digit code is on its way.{mode === "email" ? " You can also tap the link in that email." : ""}</p>
            <label>Code
              <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} value={code} autoFocus
                onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) verify(v); }} />
            </label>
            <button disabled={busy || code.length < 6}>{busy ? "Signing in…" : "Sign in"}</button>
            <div className="p-row p-small">
              <button type="button" className="link" onClick={() => { setSent(false); setCode(""); setErr(""); setNote(""); }}>{mode === "phone" ? "Use a different number" : "Use a different email"}</button>
              <button type="button" className="link" disabled={busy} onClick={() => send(true)}>Send a new code</button>
            </div>
          </>)}
          {err && <p className="err" role="alert">{err}</p>}
          {note && <p className="p-sub" role="status">{note}</p>}
        </form>
      </section>
      <section className="p-card p-connect-cta">
        <h2>{sent ? "No code after a minute?" : "New here?"}</h2>
        <p className="p-sub">{sent
          ? "Zack may not have this number or email yet. Leave your details and he'll get you set up."
          : "Thinking about buying or selling? Leave your details and Zack will reach out."}</p>
        <button type="button" className="p-btn2" onClick={() => setConnect(true)}>Let&rsquo;s connect</button>
      </section>
    </>
  );
}
