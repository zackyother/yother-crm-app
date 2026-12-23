"use client";
import { useEffect, useState } from "react";

// Step one on a phone, before signing in (Blake Talley's feedback, Dec 22: "If they don't save it
// to the Home Screen right away I can see how [they] lose the link. IMO I would make that step one").
// It comes first for a second reason: on an iPhone the Home Screen icon keeps its own sign-in,
// separate from Safari, so saving first means signing in only once. Hidden on computers, inside
// the Home Screen app itself, and once they tap "Done" or "Skip".
export function SaveFirst() {
  const [kind, setKind] = useState<"ios" | "android" | null>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem("zy-save-first") === "done") return;
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
      if (standalone) return;
      const ua = navigator.userAgent;
      if (/iPhone|iPad|iPod/.test(ua)) setKind("ios");
      else if (/Android/.test(ua)) setKind("android");
    } catch { /* private mode: skip the step */ }
  }, []);
  if (!kind) return null;
  const close = () => { try { localStorage.setItem("zy-save-first", "done"); } catch {} setKind(null); };
  const steps = kind === "ios"
    ? [<>Tap the <b>Share</b> button <ShareIcon /> at the bottom of Safari.</>, <>Scroll down, tap <b>Add to Home Screen</b>, then <b>Add</b>.</>, <>Open <b>My Home</b> from your Home Screen and sign in there.</>]
    : [<>Tap the <b>⋮</b> menu at the top right of Chrome.</>, <>Tap <b>Add to Home screen</b> (or <b>Install app</b>), then <b>Add</b>.</>, <>Open <b>My Home</b> from your Home Screen and sign in there.</>];
  return (
    <section className="p-card save-first" aria-labelledby="save-first-h">
      <p className="save-first-k">Step 1 of 2</p>
      <h2 id="save-first-h">Save this page to your Home Screen</h2>
      <p className="p-sub">It works like an app, so your page is always one tap away and you sign in only once.</p>
      <ol>{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
      <div className="save-first-acts">
        <button type="button" className="p-btn" onClick={close}>Done, sign me in</button>
        <button type="button" className="link" onClick={close}>Skip for now</button>
      </div>
    </section>
  );
}

function ShareIcon() {
  return <svg className="save-first-ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="Share"><path d="M12 3v12M8 7l4-4 4 4" /><path d="M6 11v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8" /></svg>;
}
