"use client";
import { useEffect } from "react";

// Goes through /api/track, which writes as the signed-in person. `keepalive` lets it finish when the
// tap also leaves the page. A failed call never gets in the client's way.
const tell = (body: object) => void fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => undefined);

// Tells Zack's Client activity view that a client opened something on their page. The database
// decides who it was from their sign-in, skips Zack, and drops repeats within 5 minutes.
export const track = (action: string, ref?: string | null, deal?: string | null) => tell({ action, ref, deal });

// A tap on a vendor's call, text or email button, so Zack can see which vendors clients contact.
export const trackVendor = (vendor: string, action: string, deal: string) => tell({ vendor, action, deal });

const AWAY = 30 * 60000;   // coming back after half an hour is a new visit

// Drop one on a client screen: counts the screen once it's really on their phone (links that load
// ahead of time don't count), again when they come back to it later, and taps on Text or Call Zack.
export function TrackView({ action, refId, deal }: { action: string; refId?: string; deal?: string }) {
  useEffect(() => {
    let left = 0;
    const seen = () => track(action, refId, deal);
    if (document.visibilityState === "visible") seen();
    else left = 1;
    const vis = () => {
      if (document.visibilityState === "hidden") left = Date.now();
      else if (left && Date.now() - left > AWAY) { left = 0; seen(); }
    };
    const tap = (e: MouseEvent) => {
      const href = (e.target as Element | null)?.closest?.("a")?.getAttribute("href") ?? "";
      if (href.startsWith("sms:+12567835077")) track("text_zack", null, deal);
      else if (href.startsWith("tel:+12567835077")) track("call_zack", null, deal);
    };
    document.addEventListener("visibilitychange", vis);
    document.addEventListener("click", tap, true);
    return () => { document.removeEventListener("visibilitychange", vis); document.removeEventListener("click", tap, true); };
  }, [action, refId, deal]);
  return null;
}
