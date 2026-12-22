import LegalFooter from "@/components/legal-footer";

export const metadata = { title: "Terms & Conditions · Zack Yother, Capstone Realty" };

export default function Terms() {
  return (
    <main className="wrap narrow legal">
      <p className="brand">Zack Yother <span>· Capstone Realty</span></p>
      <h1>Terms &amp; Conditions</h1>
      <p>These terms cover the Zack Yother text message program, run by Zack Yother, a licensed real estate agent with Capstone Realty in Huntsville, Alabama.</p>
      <ul>
        <li><b>What you get:</b> texts about your home purchase or sale, including sign-in codes for your client page, updates on showings, offers, deadlines and closing, and replies to your questions.</li>
        <li><b>How you sign up:</b> on the <a href="/text-signup">text sign-up page</a>, then reply YES to the one text we send to confirm. You can also text YES or START to Zack&rsquo;s texting number.</li>
        <li><b>How often:</b> message frequency varies.</li>
        <li><b>Cost:</b> message and data rates may apply.</li>
        <li><b>To stop:</b> reply STOP at any time (UNSUBSCRIBE, CANCEL, END and QUIT also work). You&rsquo;ll get one text confirming you&rsquo;ve opted out, then no more texts. Reply START to sign up again.</li>
        <li><b>Help:</b> reply HELP or INFO, or call or text <a href="tel:+12567835077">256-783-5077</a>.</li>
        <li><b>Carriers:</b> carriers are not liable for delayed or undelivered messages.</li>
        <li><b>No purchase needed:</b> consent to texts is not a condition of any purchase or service.</li>
        <li><b>Privacy:</b> see the <a href="/privacy">Privacy Policy</a> for how your information is used.</li>
      </ul>
      <h2>Contact</h2>
      <p>Zack Yother, Capstone Realty<br />103 Oakwood Avenue, Huntsville, AL 35801<br /><a href="tel:+12567835077">256-783-5077</a></p>
      <p className="muted">Last updated December 22, 2026.</p>
      <LegalFooter />
    </main>
  );
}
