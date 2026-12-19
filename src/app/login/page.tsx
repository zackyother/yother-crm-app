import { isStaging } from "@/lib/staging";
import SignIn from "./sign-in";
import StagingBox from "./staging-box";

// One sign-in page for Zack and clients: a texted (or emailed) code, plus "Let's connect" for newcomers.
// On the owner-only test copy it also offers sample sign-ins.
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; link?: string }> }) {
  const { next, link } = await searchParams;
  return (
    <div className="p-shell">
      <main className="p-main p-login">
        <div className="p-agent-head">
          <span className="p-avatar" aria-hidden="true">ZY</span>
          <div><b className="p-name">Zack Yother</b><span className="p-sub">Licensed agent · Capstone Realty</span></div>
        </div>
        <h1 className="p-big">Your home, step by step.</h1>
        <p className="p-lede">See where your sale or purchase stands, compare offers and keep up with the Huntsville market. Sign in with the mobile number or email Zack has for you. No password needed.</p>
        {isStaging() && <StagingBox />}
        <SignIn next={next} linkExpired={link === "expired"} />
        <span className="p-fine p-center">Zack Yother · Brokered by Capstone Realty · Licensed by the Alabama Real Estate Commission</span>
      </main>
    </div>
  );
}
