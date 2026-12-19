"use client";
import { useEffect, useState } from "react";

// A one-time tip on phones: put the client page on the home screen like an app.
// Hidden once they close it, when the page is already opened from the home screen,
// and on computers.
export function HomeScreenTip() {
  const [kind, setKind] = useState<"ios" | "android" | null>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem("zy-tip-home") === "done") return;
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
      if (standalone) return;
      const ua = navigator.userAgent;
      if (/iPhone|iPad|iPod/.test(ua)) setKind("ios");
      else if (/Android/.test(ua)) setKind("android");
    } catch { /* private mode: no tip */ }
  }, []);
  if (!kind) return null;
  const close = () => { try { localStorage.setItem("zy-tip-home", "done"); } catch {} setKind(null); };
  return (
    <section className="p-card c-tip" aria-label="Tip">
      <span className="c-tip-ic" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></svg>
      </span>
      <div>
        <b>Keep this page one tap away</b>
        <span className="p-sub">{kind === "ios"
          ? "In Safari, tap the Share button, then Add to Home Screen."
          : "In Chrome, tap the ⋮ menu, then Add to Home screen."}</span>
      </div>
      <button type="button" className="link c-tip-x" onClick={close} aria-label="Close tip">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </section>
  );
}
