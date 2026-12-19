"use client";

import { supabaseBrowser } from "@/lib/supabase-browser";

const PATHS: Record<string, string> = {
  call: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  text: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z",
  email: "M3 6h18v12H3zM3 7l9 6 9-6",
};

// A round call / text / email button. The phone or mail app opens as usual; on the way, the tap is
// logged (database decides who tapped) so Zack can see which vendors clients actually contact.
export function VendorButton({ vendor, deal, action, href, label }: { vendor: string; deal: string; action: "call" | "text" | "email"; href: string; label: string }) {
  return (
    <a
      className="c-vbtn"
      href={href}
      aria-label={label}
      title={label}
      onClick={() => {
        void supabaseBrowser().rpc("log_vendor_tap", { p_vendor: vendor, p_action: action, p_deal: deal }).then(() => undefined, () => undefined);
      }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[action]} /></svg>
    </a>
  );
}
