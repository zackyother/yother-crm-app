"use client";
import { useRef, useState } from "react";
import { CONSENT_TEXT } from "@/lib/consent";

const INTERESTS: { key: string; label: string }[] = [
  { key: "buying", label: "Buying" },
  { key: "selling", label: "Selling" },
  { key: "other", label: "Something else" },
];

// "Let's connect": a short form for anyone without a client page. Their details go to Zack's CRM
// as a new lead. Texts are opt-in only (box starts unticked) and still need a YES reply.
export default function ConnectForm({ phone = "", email = "", onBack }: { phone?: string; email?: string; onBack: () => void }) {
  const openedAt = useRef(Date.now());
  const [f, setF] = useState({ name: "", phone, email, interest: "", note: "", website: "" });
  const [texts, setTexts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const digits = f.phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (!f.name.trim()) return setErr("Please add your name.");
    if (f.phone.trim() && digits.length !== 10) return setErr("Please check the mobile number (10 digits).");
    if (!digits && !f.email.trim()) return setErr("Please add a mobile number or an email so Zack can reach you.");
    if (!f.interest) return setErr("Please pick what brings you here.");
    if (texts && !digits) return setErr("Add a mobile number to get texts, or untick the box.");
    setBusy(true);
    const res = await fetch("/api/connect", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, phone: digits ? `+1${digits}` : "", wantsTexts: texts, openedAt: openedAt.current }),
    }).catch(() => null);
    setBusy(false);
    if (!res) return setErr("We couldn't reach the server. Check your connection and try again.");
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return setErr(out.error ?? "Something went wrong. Please try again.");
    setDone(true);
  }

  if (done) {
    const first = f.name.trim().split(/\s+/)[0];
    return (
      <section className="p-card" role="status">
        <h2>Thanks, {first}.</h2>
        <p className="p-body">Zack has your details and will reach out soon.{texts ? " Watch for one text asking you to reply YES. That confirms you'd like texts." : ""}</p>
        <button type="button" className="p-btn2" onClick={onBack}>Back to sign in</button>
      </section>
    );
  }

  return (
    <section className="p-card">
      <h2>Let&rsquo;s connect</h2>
      <p className="p-sub">Tell Zack a little about what you need. He&rsquo;ll get back to you personally.</p>
      <form onSubmit={submit} noValidate>
        <label>Your name<input value={f.name} onChange={set("name")} autoComplete="name" autoFocus required /></label>
        <label>Mobile number<input type="tel" inputMode="tel" autoComplete="tel-national" value={f.phone} onChange={set("phone")} placeholder="256-555-0100" /></label>
        <label>Email<input type="email" inputMode="email" autoComplete="email" value={f.email} onChange={set("email")} placeholder="you@example.com" /></label>
        <fieldset className="p-choice">
          <legend>What brings you here?</legend>
          {INTERESTS.map((i) => (
            <label key={i.key} className={f.interest === i.key ? "on" : ""}>
              <input type="radio" name="interest" value={i.key} checked={f.interest === i.key} onChange={() => setF({ ...f, interest: i.key })} />
              {i.label}
            </label>
          ))}
        </fieldset>
        <label>Anything Zack should know? <span className="p-sub">(optional)</span>
          <textarea rows={3} maxLength={1000} value={f.note} onChange={set("note")} placeholder="Neighborhoods, timing, questions…" />
        </label>
        {/* Hidden from people; bots fill it in. */}
        <div className="p-hp" aria-hidden="true">
          <label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label>
        </div>
        <label className="check p-consent">
          <input type="checkbox" checked={texts} onChange={(e) => setTexts(e.target.checked)} />
          <span><b>Text me about this (optional).</b> {CONSENT_TEXT}</span>
        </label>
        <button disabled={busy}>{busy ? "Sending…" : "Send to Zack"}</button>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="p-row p-small">
          <button type="button" className="link" onClick={onBack}>Back to sign in</button>
          <a className="p-sub" href="/privacy">Privacy policy</a>
        </div>
      </form>
    </section>
  );
}
