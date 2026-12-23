import { isStaging, signupOpen } from "@/lib/staging";
import SignIn from "./sign-in";
import StagingBox from "./staging-box";
import { SaveFirst } from "@/components/save-first";

// One sign-in page for Zack and clients: a texted (or emailed) code, plus "Let's connect" for newcomers.
// On the owner-only test copy it also offers sample sign-ins.
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; link?: string; out?: string; email?: string }> }) {
  const { next, link, out, email } = await searchParams;
  return (
    <div className="p-shell">
      <main className="p-main p-login">
        <div className="p-agent-head">
          <span className="p-avatar" aria-hidden="true">ZY</span>
          <div><b className="p-name">Zack Yother</b><span className="p-sub">Licensed agent · Capstone Realty</span></div>
        </div>
        <h1 className="p-big">Your home, step by step.</h1>
        <p className="p-lede">See where your sale or purchase stands, compare offers and keep up with the Huntsville market. Sign in with the mobile number or email Zack has for you. No password needed.</p>
        {out === "1" && <p className="p-signed-out" role="status">You&rsquo;re signed out. Sign in again anytime with a new code.</p>}
        <SaveFirst />
        {isStaging() && <StagingBox />}
        <SignIn signup={signupOpen()} next={next} linkExpired={link === "expired"} prefillEmail={typeof email === "string" ? email.slice(0, 200) : undefined} />
        <span className="p-fine p-center">Zack Yother · Brokered by Capstone Realty · Licensed by the Alabama Real Estate Commission<br /><a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms &amp; Conditions</a> · <a href="/text-signup">Text sign-up</a></span>
      </main>
    </div>
  );
}
