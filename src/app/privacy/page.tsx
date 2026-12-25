import LegalFooter from "@/components/legal-footer";

export const metadata = { title: "Privacy Policy · Zack Yother, Capstone Realty" };

export default function Privacy() {
  return (
    <main className="wrap narrow legal">
      <p className="brand">Zack Yother <span>· Capstone Realty</span></p>
      <h1>Privacy Policy</h1>
      <p>This Privacy Policy explains how Zack Yother, a licensed real estate agent with Capstone Realty in Huntsville, Alabama, collects and uses your information on this website, on your client page and through the Zack Yother text message program.</p>

      <h2>What we collect</h2>
      <ul>
        <li>Your name, mobile number and email address.</li>
        <li>Details about your home purchase or sale, such as the property address, key dates, documents and notes about your transaction.</li>
        <li>Your text sign-up: the date, the consent wording you agreed to, and your YES or STOP replies.</li>
        <li>Messages you send us by text or through your client page.</li>
        <li>How you use your client page while you&rsquo;re signed in, such as when you visit and which screens, homes and documents you open. We keep this for up to one year.</li>
        <li>Your phone&rsquo;s location, only when you ask us to find the home you&rsquo;re standing in front of. Your phone sends us the general area, not your exact spot, and we don&rsquo;t save it.</li>
        <li>A picture you take of a home, only if you choose to keep it. We remove details hidden in the file, such as where and when it was taken. You and Zack can see it, and you can delete it anytime.</li>
        <li>What you ask the AI assistant, if you choose to use it. We don&rsquo;t save the chat. We do keep a count of messages and what they cost.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To help you buy or sell your home and keep you updated on each step.</li>
        <li>To send sign-in codes for your client page.</li>
        <li>To answer your questions.</li>
        <li>To see what&rsquo;s useful on your client page, so we can improve it and follow up with you.</li>
        <li>To keep a record of your text consent and any opt-out.</li>
      </ul>

      <h2>Text messages</h2>
      <p><b>We do not sell or share your SMS opt-in data or personal information with third parties for marketing purposes.</b></p>
      <p>No mobile information will be shared with third parties or affiliates for marketing or promotional purposes. Text message sign-up information and consent are never shared with any third party.</p>

      <h2>Who else sees your information</h2>
      <ul>
        <li>Companies that run this website and deliver our texts (website hosting, database and text message services), only so they can provide that service.</li>
        <li>Anthropic, the company whose AI service (Claude) writes the assistant&rsquo;s answers. When you use the assistant, it receives your question and the details looked up to answer it, such as your dates or the wording of a document you ask about. Anthropic says it deletes these within 30 days in most cases and doesn&rsquo;t use them to train its AI. If you don&rsquo;t use the assistant, nothing is sent.</li>
        <li>People involved in your transaction when it&rsquo;s needed to complete it, such as Capstone Realty, your lender, the title company, inspectors and the other agent. This never includes your text sign-up or consent.</li>
        <li>Anyone the law requires us to share it with.</li>
      </ul>

      <h2>Your choices</h2>
      <ul>
        <li>Reply STOP to any text to stop getting texts. Reply HELP for help.</li>
        <li>To see, change or delete your information, call or text <a href="tel:+12567835077">256-783-5077</a>.</li>
      </ul>

      <h2>Contact</h2>
      <p>Zack Yother, Capstone Realty<br />103 Oakwood Avenue, Huntsville, AL 35801<br /><a href="tel:+12567835077">256-783-5077</a></p>

      <p className="muted">If this policy changes, we&rsquo;ll post the new version here and update the date below.</p>
      <p className="muted">Last updated December 24, 2026.</p>
      <LegalFooter />
    </main>
  );
}
