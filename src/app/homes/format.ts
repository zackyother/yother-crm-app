// Small display helpers shared by server pages and client parts of home search.
export const money = (v: number | null | undefined) => (v == null ? "Price on request" : v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));

export function openLabel(o: { start_at: string; end_at: string | null }) {
  const tz = { timeZone: "America/Chicago" } as const;
  const day = new Date(o.start_at).toLocaleDateString("en-US", { ...tz, weekday: "short", month: "short", day: "numeric" });
  const t = (x: string) => new Date(x).toLocaleTimeString("en-US", { ...tz, hour: "numeric", minute: "2-digit" }).replace(":00", "").replace(" ", "").toLowerCase();
  return `Open ${day}, ${t(o.start_at)}${o.end_at ? `–${t(o.end_at)}` : ""}`;
}
