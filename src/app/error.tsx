"use client";

// Shown when a page can't load (for example the database is waking up). Plain words and a way out.
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="p-shell">
      <main className="p-main p-login">
        <section className="p-card p-oops">
          <span className="p-avatar" aria-hidden="true">ZY</span>
          <h1>This page didn&rsquo;t load</h1>
          <p className="p-sub">It&rsquo;s usually a hiccup that clears in a few seconds. Try again, or text Zack if it keeps happening.</p>
          <button type="button" className="p-btn" onClick={() => reset()}>Try again</button>
          <a className="p-btn2" href="sms:+12567835077">Text Zack</a>
        </section>
      </main>
    </div>
  );
}
