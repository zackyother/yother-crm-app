"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import ConnectForm from "./connect-form";
import CreateAccount from "./create-account";

type Mode = "phone" | "email";

// One sign-in for Zack and clients: a texted code (or, until texting is approved, an emailed one).
// Everyone sees the same next screen, whether or not their number is on file, so the page never
// says who is a client. If no code comes, "Let's connect" is right there.
export default function SignIn({ next, linkExpired, prefillEmail, signup = false }: { signup?: boolean; next?: string; linkExpired?: boolean; prefillEmail?: string }) {
  const [mode, setMode] = useState<Mode>(prefillEmail ? "email" : "phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState(prefillEmail ?? "");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [connect, setConnect] = useState(false);
  const [create, setCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(linkExpired ? "That sign-in link has expired or was already used. Ask for a new code below." : "");
  const [note, setNote] = useState("");
  const [wait, setWait] = useState(0);        // seconds until "Send a new code" works again
  const [done, setDone] = useState(false);
  const codeBox = useRef<HTMLInputElement>(null);
  const sb = supabaseBrowser();

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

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
    if (!error) { setDone(true); window.location.href = dest; return; }
    setBusy(false);
    const why = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
    setErr(why.includes("expired")
      ? "That code has expired. Tap Send a new code."
      : why.includes("rate") || error.status === 429
        ? "Too many tries for now. Wait a minute, then try again."
        : `That code doesn't match. Check the newest ${mode === "phone" ? "text" : "email"} and try again.`);
    setCode("");
    codeBox.current?.focus();
  }

  if (create && signup) {
    return <CreateAccount email={mode === "email" ? email : ""} phone={mode === "phone" ? phone : ""} onBack={() => setCreate(false)} />;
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
              <label className="p-field"><span className="sr-only">Mobile number</span>
                <input type="tel" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Your mobile number" autoFocus />
              </label>
            ) : (
              <label className="p-field"><span className="sr-only">Email</span>
                <input type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus />
              </label>
            )}
            {err && <p className="err p-err" role="alert">{err}</p>}
            <button disabled={busy}>{busy ? "Sending…" : mode === "phone" ? "Text me a code" : "Email me a code"}</button>
          </>) : (<>
            <div className="p-code-head">
              <span className="p-code-icon" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  {mode === "phone" ? <path d="M4 5.5h16v10H9l-4.5 4v-4H4z" /> : <><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="M4 7l8 6 8-6" /></>}
                </svg>
              </span>
              <div>
                <h2>{mode === "phone" ? "Check your texts" : "Check your email"}</h2>
                <p className="p-sub">If {where} is the {mode === "phone" ? "number" : "email"} Zack has for you, a 6-digit code is on its way.{mode === "email" ? " You can also tap the button in that email." : ""}</p>
              </div>
            </div>
            <label className="p-field"><span className="sr-only">6-digit code</span>
              <input ref={codeBox} className="p-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} value={code} autoFocus
                placeholder="••••••" aria-describedby="code-help"
                onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); setErr(""); if (v.length === 6) verify(v); }} />
            </label>
            {err && <p className="err p-err" role="alert">{err}</p>}
            {note && !err && <p className="p-sub p-note-ok" role="status">{note}</p>}
            <button disabled={busy || code.length < 6}>{done ? "Opening your page…" : busy ? "Checking…" : "Sign in"}</button>
            <div className="p-row p-small" id="code-help">
              <button type="button" className="link" onClick={() => { setSent(false); setCode(""); setErr(""); setNote(""); }}>{mode === "phone" ? "Use a different number" : "Use a different email"}</button>
              <button type="button" className="link" disabled={busy || wait > 0} onClick={() => send(true)}>{wait > 0 ? `New code in 0:${String(wait).padStart(2, "0")}` : "Send a new code"}</button>
            </div>
          </>)}
        </form>
      </section>
      <section className="p-card p-connect-cta">
        <h2>{sent ? "No code after a minute?" : "New here?"}</h2>
        <p className="p-sub">{signup
          ? (sent
            ? "This number or email may not have an account yet. Create a free one in a minute, or leave your details and Zack will get you set up."
            : "Create a free account to search homes and save favorites. Or leave your details and Zack will reach out.")
          : (sent
            ? "Zack may not have this number or email yet. Leave your details and he'll get you set up."
            : "Thinking about buying or selling? Leave your details and Zack will reach out.")}</p>
        {signup && <button type="button" className="p-btn" onClick={() => setCreate(true)}>Create a free account</button>}
        <button type="button" className="p-btn2" onClick={() => setConnect(true)}>Let&rsquo;s connect</button>
      </section>
    </>
  );
}
