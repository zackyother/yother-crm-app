"use client";
import { useState } from "react";
import Link from "next/link";
import { CONSENT_TEXT } from "@/lib/consent";
import LegalFooter from "@/components/legal-footer";

export function PersonalSignup({ token, first, last4 }: { token: string; first: string | null; last4: string | null }) {
  const [agree, setAgree] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (!agree) return setErr("Please tick the box to agree to texts.");
    setBusy(true);
    const res = await fetch("/api/text-signup/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    const out = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) setErr(out.error ?? "Something went wrong. Please try again."); else setDone(true);
  }

  if (!first || !last4) {
    return (
      <main className="wrap narrow legal">
        <p className="brand">Zack Yother <span>· Capstone Realty</span></p>
        <h1>This link has expired</h1>
        <p className="muted">Ask Zack for a new one, or <Link href="/text-signup">sign up here</Link> with your name and mobile number.</p>
        <LegalFooter />
      </main>
    );
  }

  return (
    <main className="wrap narrow legal">
      <p className="brand">Zack Yother <span>· Capstone Realty</span></p>
      {done ? (
        <section className="legal-done" role="status">
          <h1>Check your texts</h1>
          <p>Thanks, {first}. We&rsquo;re texting your cell ending in <b>{last4}</b> from Zack Yother to confirm.</p>
          <p><b>Reply YES to that text.</b> Then we&rsquo;ll text you the link to your page. You won&rsquo;t get any other texts from us until you reply YES.</p>
          <p className="muted">Message frequency varies. Message and data rates may apply. Reply HELP for help or STOP to opt out at any time.</p>
        </section>
      ) : (
        <form onSubmit={submit} noValidate>
          <h1>Hi {first}, your private home page is ready</h1>
          <section className="join-why" aria-label="What this is">
            <p>Zack set up a page just for you. It shows where your sale or purchase stands, every date and document, and each update from Zack as it happens.</p>
            <ol className="join-steps">
              <li><b>Sign up below</b> so Zack can text you.</li>
              <li><b>Reply YES</b> to the text you get.</li>
              <li><b>Tap the link</b> we text back to open your page.</li>
            </ol>
            <video className="join-video" controls playsInline preload="none" poster="/videos/how-sign-in-works.jpg" aria-label="How signing in works, 23 seconds">
              <source src="/videos/how-sign-in-works.mp4" type="video/mp4" />
            </video>
            <p className="muted join-video-cap">How signing in works, 23 seconds. No app or password needed.</p>
          </section>
          <h2 className="join-h2">Get texts from Zack</h2>
          <p className="muted">Sign-in links and codes for your page, updates on showings, offers and closing dates, and answers to your questions.</p>
          <p>Texts go to your cell ending in <b>{last4}</b>. <Link href="/text-signup">Different number?</Link></p>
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
