import { LandingForm, AppOpenToSignIn } from "./landing-form";
import "./landing.css";

const ZACK_CELL = "+12567835077";

// Public front door (Dec 23, Zack: "a landing page for prospective clients ... something that I
// could put in my IG bio"). Signed-out visitors to "/" see this; signed-in people still go
// straight to their page. One sign-up box leads into the text sign-up, the YES reply makes them
// a Lead and texts them the link to their own page.
export function Landing({ preview = false }: { preview?: boolean }) {
  return (
    <div className="lp">
      {!preview && <AppOpenToSignIn />}
      <header className="lp-top">
        <div className="lp-brand">
          <span className="p-avatar sm" aria-hidden="true">ZY</span>
          <span><b>Zack Yother</b><span>Brokered by Capstone Realty</span></span>
        </div>
        <a className="lp-signin" href="/login">Client sign-in</a>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-hero-copy">
            <p className="lp-kicker">Huntsville and Madison County real estate</p>
            <h1>Your own real estate page, free.</h1>
            <p className="lp-lede">Thinking about buying or selling, or just curious what your home is worth? Get a private page with the local market, plain answers and a direct line to Zack. No app and no password.</p>
            <div className="lp-hero-acts">
              <a className="lp-cta" href="#start">Get my free page</a>
              <a className="lp-cta2" href="/login">Already a client? Sign in</a>
            </div>
          </div>
          <Preview />
        </section>

        <section className="lp-gives" aria-labelledby="lp-gives-h">
          <h2 id="lp-gives-h">What your free page gives you</h2>
          <div className="lp-grid">
            <Give icon="chart" t="The Huntsville market" s="Local market news and Zack's own notes, in one place." />
            <Give icon="home" t="What's your home worth?" s="Ask with one tap and Zack sends you a market analysis." />
            <Give icon="book" t="Plain answers" s="Straight answers to the questions buyers and sellers ask most." />
            <Give icon="chat" t="A direct line to Zack" s="Text or call him from your page whenever something comes up." />
          </div>
          <p className="lp-grow">When you&rsquo;re ready to buy or sell, the same page tracks every step, date, offer and document until closing day.</p>
        </section>

        <section className="lp-how" aria-labelledby="lp-how-h">
          <div className="lp-how-copy">
            <h2 id="lp-how-h">Three steps, about a minute</h2>
            <ol className="lp-steps">
              <li><span><b>Sign up below</b> with your name and mobile number.</span></li>
              <li><span><b>Reply YES</b> to the text you get from Zack.</span></li>
              <li><span><b>Tap the link</b> we text back to open your page.</span></li>
            </ol>
            <p className="lp-muted">Each time you sign in, you get a fresh code by text. Nothing to remember.</p>
          </div>
          <figure className="lp-video">
            <video controls playsInline preload="none" poster="/videos/how-sign-in-works.jpg" aria-label="How signing in works, 23 seconds">
              <source src="/videos/how-sign-in-works.mp4" type="video/mp4" />
            </video>
            <figcaption>How signing in works, 23 seconds</figcaption>
          </figure>
        </section>

        <section className="lp-start" id="start" aria-labelledby="lp-start-h">
          <div className="lp-start-copy">
            <h2 id="lp-start-h">Get your free page</h2>
            <p>It&rsquo;s yours to keep, whether you move this year, in five years or never.</p>
            <p className="lp-muted">Rather talk first? <a href={`sms:${ZACK_CELL}`}>Text</a> or <a href={`tel:${ZACK_CELL}`}>call Zack</a> at 256-783-5077.</p>
          </div>
          <div className="lp-start-card"><LandingForm /></div>
        </section>
      </main>

      <footer className="lp-foot">
        <p>Zack Yother · Brokered by Capstone Realty · Licensed by the Alabama Real Estate Commission</p>
        <p>103 Oakwood Avenue, Huntsville, AL 35801 · <a href={`tel:${ZACK_CELL}`}>256-783-5077</a></p>
        <nav aria-label="Site pages">
          <a href="/login">Client sign-in</a>
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms &amp; Conditions</a>
          <a href="/text-signup">Text sign-up</a>
        </nav>
      </footer>
    </div>
  );
}

function Give({ icon, t, s }: { icon: keyof typeof ICONS; t: string; s: string }) {
  return (
    <div className="lp-give">
      <span className="lp-give-ic" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[icon]} /></svg>
      </span>
      <div><b>{t}</b><span>{s}</span></div>
    </div>
  );
}

const ICONS = {
  chart: "M4 19h16M7 15l3.5-4 3 2.5L18 8",
  home: "M4 11l8-6.5 8 6.5M6.5 9.5V19h11V9.5",
  book: "M5 5.5A2 2 0 0 1 7 4h12v14H7a2 2 0 0 0-2 2zM5 5.5V20",
  chat: "M4 5.5h16v10H9l-4.5 4v-4H4z",
};

// A drawn sample of a client page mid-sale. Every name and number is made up and marked Sample.
function Preview() {
  return (
    <figure className="lp-phone" aria-label="Sample client page with made-up names and numbers">
      <div className="lp-screen">
        <span className="lp-sample">Sample</span>
        <p className="lp-hi">Good morning, Jordan</p>
        <div className="lp-card">
          <div className="lp-art" aria-hidden="true"><span className="lp-roof" /><span className="lp-house" /></div>
          <div className="lp-card-body">
            <b>123 Sample Ridge Dr</b>
            <span className="lp-small">Huntsville · $389,900</span>
            <div className="c-steps" aria-hidden="true"><span className="is-done" /><span className="is-done" /><span className="is-now" /><span /><span /><span /></div>
            <span className="lp-stage">Step 3 of 6 · Under contract</span>
            <div className="lp-next">
              <span className="lp-tile"><span>MAR</span><b>14</b></span>
              <span><b>Inspection</b><span className="lp-small">Up next</span></span>
            </div>
          </div>
        </div>
        <div className="lp-msg">
          <span className="lp-small">Latest from Zack</span>
          <p>The buyer&rsquo;s inspector is booked for Friday at 10. Nothing for you to do yet.</p>
        </div>
        <div className="lp-mini">
          <span>Offers</span><span>Documents</span><span>Market</span>
        </div>
      </div>
      <figcaption>A sample page for a home sale. Names and numbers are made up.</figcaption>
    </figure>
  );
}
