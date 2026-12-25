"use client";
import { startTransition } from "react";
import { useRouter } from "next/navigation";

// Shown when a page can't load (for example the database is waking up). Plain words and a way out.
// Trying again has to ask the server for the page once more: reset() alone would show the same failure.
export default function Error({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  return (
    <div className="p-shell">
      <main className="p-main p-login">
        <section className="p-card p-oops">
          <span className="p-avatar" aria-hidden="true">ZY</span>
          <h1>This page didn&rsquo;t load</h1>
          <p className="p-sub">It&rsquo;s usually a hiccup that clears in a few seconds. Try again, or text Zack if it keeps happening.</p>
          <button type="button" className="p-btn" onClick={() => startTransition(() => { router.refresh(); reset(); })}>Try again</button>
          <a className="p-btn2" href="sms:+12567835077">Text Zack</a>
        </section>
      </main>
    </div>
  );
}
