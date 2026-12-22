// Shared footer for the public text sign-up, Privacy Policy and Terms & Conditions pages.
export default function LegalFooter() {
  return (
    <footer className="legal-foot">
      <nav aria-label="Text program pages">
        <a href="/text-signup">Text sign-up</a>
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms &amp; Conditions</a>
      </nav>
      <p>Zack Yother · Capstone Realty · 103 Oakwood Avenue, Huntsville, AL 35801 · <a href="tel:+12567835077">256-783-5077</a></p>
    </footer>
  );
}
