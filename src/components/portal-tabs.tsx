import Link from "next/link";

// Bottom tabs on every client screen.
const ICONS: Record<string, React.ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  offers: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h7M9 17h5" /></>,
  homes: <><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></>,
  market: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  docs: <path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
};

export function PortalTabs({ current, selling, hasDeal = true, dealParam }: { current: string; selling?: boolean; hasDeal?: boolean; dealParam?: string }) {
  // Someone buying and selling at once keeps the home they picked as they move between tabs.
  const d = (href: string) => (dealParam && href.startsWith("/deal") ? `${href}${href.includes("?") ? "&" : "?"}deal=${dealParam}` : href);
  const tabs = [
    ...(hasDeal ? [{ key: "home", label: "Home", href: "/deal" }] : []),
    ...(selling ? [{ key: "offers", label: "Offers", href: "/deal?tab=offers" }] : []),
    // Documents stays on for anyone with a deal, active or closed: their private folder.
    ...(hasDeal ? [{ key: "docs", label: "Documents", href: "/deal?tab=docs" }] : []),
    { key: "homes", label: "Homes", href: "/homes" },
    ...(hasDeal ? [{ key: "market", label: "Market", href: "/deal?tab=market" }] : []),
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
