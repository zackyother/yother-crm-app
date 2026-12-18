import { isStaging } from "@/lib/staging";
import PhoneSignIn from "./phone-sign-in";
import StagingBox from "./staging-box";

// One sign-in page for Zack and clients: enter a phone number, get a texted code.
// On the owner-only test copy it also offers sample sign-ins.
export default function Login() {
  return (
    <div className="p-shell">
      <main className="p-main p-login">
        <div className="p-agent-head">
          <span className="p-avatar" aria-hidden="true">ZY</span>
          <div><b className="p-name">Zack Yother</b><span className="p-sub">Licensed agent · Capstone Realty</span></div>
        </div>
        <h1 className="p-big">Your home, step by step.</h1>
        <p className="p-lede">See where your sale or purchase stands, compare offers and keep up with the Huntsville market. Sign in with the phone number Zack has for you.</p>
        {isStaging() && <StagingBox />}
        <section className="p-card"><PhoneSignIn /></section>
        <span className="p-fine p-center">Zack Yother · Brokered by Capstone Realty · Licensed by the Alabama Real Estate Commission</span>
      </main>
    </div>
  );
}
