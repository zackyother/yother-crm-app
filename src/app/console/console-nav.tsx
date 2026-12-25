"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Console navigation: a sidebar on computers; on phones a slim top bar plus a bottom tab bar,
// with the less-used pages in a "More" sheet.
const I: Record<string, React.ReactNode> = {
  today: <path d="M4 12.5l4.5 4.5L20 6.5" />,
  contacts: <><circle cx="9" cy="8" r="3.4" /><path d="M2.8 19.5c.8-3.4 3.3-5.3 6.2-5.3s5.4 1.9 6.2 5.3M15.5 5.2a3.3 3.3 0 0 1 0 6.1M18 14.6c1.8.8 2.9 2.4 3.3 4.9" /></>,
  deals: <><rect x="4.5" y="3.5" width="15" height="17" rx="2.5" /><path d="M8.5 8.5h7M8.5 12.5h7M8.5 16.5h4" /></>,
  messages: <path d="M4 5.5h16v10H9l-4.5 4v-4H4z" />,
  more: <><circle cx="5.5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="18.5" cy="12" r="1.3" /></>,
};
const MAIN = [
  { href: "/console", label: "Today", icon: "today" },
  { href: "/console/contacts", label: "Contacts", icon: "contacts" },
  { href: "/console/deals", label: "Deals", icon: "deals" },
  { href: "/console/messages", label: "Messages", icon: "messages" },
];
const REST = [
  { href: "/console/activity", label: "Client activity" },
  { href: "/console/assistant", label: "Page assistant" },
  { href: "/console/listings", label: "Listings" },
  { href: "/console/buyers", label: "Buyers" },
  { href: "/console/vendors", label: "Vendors" },
  { href: "/console/market", label: "Market" },
  { href: "/console/reports", label: "Reports" },
  { href: "/console/mls", label: "MLS feed" },
  { href: "/console/backups", label: "Backups" },
  { href: "/homes", label: "Client view: Homes" },
];
const Svg = ({ k }: { k: string }) => (
  <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{I[k]}</svg>
);

export function ConsoleNav() {
  const path = usePathname() || "/console";
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  const on = (href: string) => (href === "/console" ? path === "/console" : path === href || path.startsWith(href + "/"));
  const restOn = REST.some((r) => on(r.href));
  const signOut = (
    <div className="cn-out">
      <Link className="cn-public" href="/?preview=landing" target="_blank" rel="noopener">Your public page ↗</Link>
      <form action="/logout" method="post"><button className="link">Sign out</button></form>
    </div>
  );
  return (
    <>
      <nav className="cn-side" aria-label="Console">
        <p className="brand">Yother Realty</p>
        {[...MAIN, ...REST].map((l) => (
          <Link key={l.href} href={l.href} className={on(l.href) ? "on" : ""} aria-current={on(l.href) ? "page" : undefined}>{l.label}</Link>
        ))}
        {signOut}
      </nav>
      <header className="cn-top">
        <p className="brand">Yother Realty</p>
        <span className="cn-where">{[...MAIN, ...REST].find((l) => on(l.href))?.label ?? ""}</span>
      </header>
      <nav className="cn-tabs" aria-label="Console">
        {MAIN.map((l) => (
          <Link key={l.href} href={l.href} className={on(l.href) ? "on" : ""} aria-current={on(l.href) ? "page" : undefined}><Svg k={l.icon} />{l.label}</Link>
        ))}
        <button type="button" className={`link ${restOn || open ? "on" : ""}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}><Svg k="more" />More</button>
      </nav>
      {open && (
        <div className="cn-sheet-wrap" onClick={() => setOpen(false)}>
          <div className="cn-sheet" role="dialog" aria-label="More pages" onClick={(e) => e.stopPropagation()}>
            {REST.map((l) => (
              <Link key={l.href} href={l.href} className={on(l.href) ? "on" : ""}>{l.label}<span aria-hidden="true">›</span></Link>
            ))}
            {signOut}
          </div>
        </div>
      )}
    </>
  );
}
