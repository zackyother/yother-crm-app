import { isStaging } from "@/lib/staging";
import PhoneSignIn from "./phone-sign-in";
import StagingBox from "./staging-box";

// One sign-in page for Zack and clients: enter a phone number, get a texted code.
// On the owner-only test copy it also offers sample sign-ins.
export default function Login() {
  return (
    <main className="wrap narrow">
      <p className="brand">Zack Yother <span>· Capstone Realty</span></p>
      <h1>Sign in</h1>
      {isStaging() && <StagingBox />}
      <PhoneSignIn />
    </main>
  );
}
