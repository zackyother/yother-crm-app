"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

// One sign-in page for Zack and clients: enter a phone number, get a texted code.
// The code box is marked as a one-time code, so iPhones and Androids offer to fill it from the text.
export default function PhoneSignIn({ next }: { next?: string }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const sb = supabaseBrowser();
  const digits = phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  const e164 = `+1${digits}`;
  const pretty = digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : phone;
  const dest = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  async function send(again = false) {
    setErr(""); setNote("");
    if (digits.length !== 10) { setErr("Enter your 10-digit mobile number."); return; }
    setBusy(true);
    const { error } = await sb.auth.signInWithOtp({ phone: e164, options: { shouldCreateUser: false } });
    setBusy(false);
    if (error) {
      const unknown = /not found|signups not allowed|user/i.test(error.message);
      setErr(unknown ? "That number isn't set up for a client page yet. Text Zack at 256-783-5077 and he'll add you." : "We couldn't send a code just now. Try again in a minute.");
    } else { setSent(true); if (again) setNote("New code sent."); }
  }
  async function verify(value = code) {
    setErr("");
    if (value.length < 6) return;
    setBusy(true);
    const { error } = await sb.auth.verifyOtp({ phone: e164, token: value, type: "sms" });
    setBusy(false);
    if (error) setErr("That code didn't work. Check the latest text and try again."); else window.location.href = dest;
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (sent) verify(); else send(); }}>
      {!sent ? (<>
        <label>Mobile number
          <input type="tel" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="256-555-0100" autoFocus />
        </label>
        <button disabled={busy}>{busy ? "Sending…" : "Text me a code"}</button>
      </>) : (<>
        <p className="p-sub">We texted a 6-digit code to {pretty}.</p>
        <label>Code
          <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} value={code} autoFocus
            onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) verify(v); }} />
        </label>
        <button disabled={busy || code.length < 6}>{busy ? "Signing in…" : "Sign in"}</button>
        <div className="p-row p-small">
          <button type="button" className="link" onClick={() => { setSent(false); setCode(""); }}>Use a different number</button>
          <button type="button" className="link" disabled={busy} onClick={() => send(true)}>Send a new code</button>
        </div>
      </>)}
      {err && <p className="err" role="alert">{err}</p>}
      {note && <p className="p-sub" role="status">{note}</p>}
    </form>
  );
}
