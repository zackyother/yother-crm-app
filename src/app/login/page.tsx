"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

// One sign-in page for Zack and clients: enter a phone number, get a texted code.
export default function Login() {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const sb = supabaseBrowser();
  const e164 = () => { const d = phone.replace(/\D/g, ""); return d.length === 10 ? `+1${d}` : `+${d}`; };

  async function send() {
    setErr("");
    const { error } = await sb.auth.signInWithOtp({ phone: e164(), options: { shouldCreateUser: false } });
    if (error) setErr("That number isn't set up yet. Text Zack at 256-783-5077."); else setSent(true);
  }
  async function verify() {
    setErr("");
    const { error } = await sb.auth.verifyOtp({ phone: e164(), token: code, type: "sms" });
    if (error) setErr("That code didn't work. Try again."); else window.location.href = "/";
  }

  return (
    <main className="wrap narrow">
      <p className="brand">Zack Yother <span>· Capstone Realty</span></p>
      <h1>Sign in</h1>
      {!sent ? (<>
        <label>Mobile number<input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="256-555-0100" /></label>
        <button onClick={send}>Text me a code</button>
      </>) : (<>
        <label>6-digit code<input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} /></label>
        <button onClick={verify}>Sign in</button>
      </>)}
      {err && <p className="err">{err}</p>}
    </main>
  );
}
