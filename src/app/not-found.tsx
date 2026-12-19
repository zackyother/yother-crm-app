import Link from "next/link";

export default function NotFound() {
  return (
    <div className="p-shell">
      <main className="p-main p-login">
        <section className="p-card p-oops">
          <span className="p-avatar" aria-hidden="true">ZY</span>
          <h1>We couldn&rsquo;t find that page</h1>
          <p className="p-sub">The link may be old or mistyped. Your page is always one tap away below.</p>
          <Link className="p-btn" href="/">Go to my page</Link>
          <a className="p-btn2" href="sms:+12567835077">Text Zack</a>
        </section>
      </main>
    </div>
  );
}
