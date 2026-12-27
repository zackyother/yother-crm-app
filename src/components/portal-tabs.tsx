import Link from "next/link";

// Bottom tabs on every client screen.
const ICONS: Record<string, React.ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  offers: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h7M9 17h5" /></>,
  showings: <><circle cx="15" cy="9" r="5" /><path d="M11.5 12.5L4 20M7 17l2.5 2.5" /></>,
  tours: <><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  homes: <><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></>,
  market: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  answers: <><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /><path d="M10 9.5a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9v.4M12 15.5h.01" /></>,
  docs: <path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
};

export function PortalTabs({ current, selling, showings, tours, hasDeal = true, dealParam, extraParam }: { current: string; selling?: boolean; showings?: boolean; tours?: boolean | string | null; hasDeal?: boolean; dealParam?: string; extraParam?: string }) {
  // Someone buying and selling at once keeps the home they picked as they move between tabs.
  // extraParam keeps "View as client" on as Zack moves between the client's tabs.
  const add = (href: string, p?: string) => (p && href.startsWith("/deal") ? `${href}${href.includes("?") ? "&" : "?"}${p}` : href);
  const d = (href: string) => add(add(href, dealParam ? `deal=${dealParam}` : undefined), extraParam);
  const tabs = [
    // Everyone has a Home tab: people with no deal yet get the same dashboard, not started.
    { key: "home", label: "Home", href: "/deal" },
    ...(selling && showings ? [{ key: "showings", label: "Showings", href: "/deal?tab=showings" }] : []),
    ...(selling ? [{ key: "offers", label: "Offers", href: "/deal?tab=offers" }] : []),
    // A buyer who's still looking gets Tours. Someone who's also selling keeps the seller's bar, since
    // a sixth tab wouldn't fit; their Home still leads to Tours. Off the deal page, `tours` says which purchase.
    ...(tours && !selling ? [{ key: "tours", label: "Tours", href: `/deal?tab=tours${typeof tours === "string" ? `&deal=${tours}` : ""}` }] : []),
    // Documents stays on for anyone with a deal, active or closed: their private folder.
    ...(hasDeal ? [{ key: "docs", label: "Documents", href: "/deal?tab=docs" }] : []),
    // While a home is on the market its showings matter most, so they take the Homes place. Home
    // search stays one tap away from the "for sale near you" card on Home.
    ...(selling && showings ? [] : [{ key: "homes", label: "Homes", href: "/homes" }]),
    { key: "market", label: "Market", href: "/deal?tab=market" },
    // Answers gets its own tab only where there's room (accounts without a deal). Everyone else
    // reaches it from the cards on Home and Offers, so the bar never goes past five tabs.
    ...(!hasDeal ? [{ key: "answers", label: "Answers", href: "/answers" }] : []),
  ];
  return (
    <nav className="p-tabs" aria-label="Main">
      {tabs.map((t) => (
        <Link key={t.key} href={d(t.href)} className={t.key === current ? "on" : ""} aria-current={t.key === current ? "page" : undefined}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{ICONS[t.key]}</svg>{t.label}
        </Link>
      ))}
    </nav>
  );
}
