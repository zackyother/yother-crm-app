"use client";
import Link from "next/link";
import { useState } from "react";
import type { ListingCard } from "@/lib/mls";

export const money = (v: number | null | undefined) => (v == null ? "Price on request" : v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));
const STATUS: Record<string, [string, string]> = {
  Active: ["For sale", "h-badge-active"], "Coming Soon": ["Coming soon", "h-badge-soon"], Pending: ["Pending", "h-badge-pending"],
  "Active Under Contract": ["Under contract", "h-badge-pending"], Closed: ["Sold", "h-badge-closed"],
};

export function shown(h: Pick<ListingCard, "unparsed_address" | "city" | "internet_address_display_yn">) {
  if (!h.internet_address_display_yn) return h.city ? `Address withheld · ${h.city}` : "Address withheld";
  return [h.unparsed_address, h.city].filter(Boolean).join(", ");
}

export function openLabel(o: { start_at: string; end_at: string | null }) {
  const tz = { timeZone: "America/Chicago" } as const;
  const day = new Date(o.start_at).toLocaleDateString("en-US", { ...tz, weekday: "short" });
  const t = (x: string) => new Date(x).toLocaleTimeString("en-US", { ...tz, hour: "numeric", minute: "2-digit" }).replace(":00", "").replace(" ", "").toLowerCase();
  return `Open ${day} ${t(o.start_at)}${o.end_at ? `–${t(o.end_at)}` : ""}`;
}

export const HeartIcon = ({ on }: { on?: boolean }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20.5s-7.5-4.6-9.2-9.3C1.6 7.8 3.8 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.4 0 5.6 3.3 4.4 6.7-1.7 4.7-9.2 9.3-9.2 9.3z" />
  </svg>
);

export function Photo({ src, alt, eager }: { src: string | null; alt: string; eager?: boolean }) {
  const [state, setState] = useState<"loading" | "ok" | "bad">(src ? "loading" : "bad");
  if (!src || state === "bad") {
    return (
      <div className="h-photo-empty" role="img" aria-label={`${alt} (photo coming)`}>
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>
        <span>Photos coming</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" className={state === "loading" ? "loading" : ""}
    // A photo can finish loading before the page's scripts start; check once they do.
    ref={(img) => { if (img?.complete && state === "loading") setState(img.naturalWidth ? "ok" : "bad"); }}
    onLoad={() => setState("ok")} onError={() => setState("bad")} />;
}

type Props = {
  h: ListingCard;
  reaction?: "like" | "pass" | null;
  canReact: boolean;
  onReact?: (key: string, r: "like" | "pass") => void;
  hot?: boolean;
  onHover?: (key: string | null) => void;
  eager?: boolean;
  compact?: boolean;
};

// One home in the results: big photo, heart, price, beds/baths/size, address, what's new about it,
// and the listing brokerage's name (an IDX rule).
export function HomeCard({ h, reaction, canReact, onReact, hot, onHover, eager }: Props) {
  const [pop, setPop] = useState(false);
  const sold = h.standard_status === "Closed";
  const price = sold ? h.close_price ?? h.list_price : h.list_price;
  const cut = !sold && h.original_list_price && h.list_price && h.list_price < h.original_list_price ? h.original_list_price - h.list_price : 0;
  const isNew = !sold && h.standard_status !== "Coming Soon" && h.days_on_market != null && h.days_on_market <= 7;
  const [label, cls] = STATUS[h.standard_status ?? ""] ?? [h.standard_status ?? "", ""];
  const addr = shown(h);
  const land = h.home_type === "land";
  const tagText = h.open_house ? openLabel(h.open_house)
    : cut ? `Price cut $${cut >= 1000 ? `${Math.round(cut / 1000)}K` : cut}`
    : isNew ? (h.days_on_market === 0 ? "New today" : `New · ${h.days_on_market} ${h.days_on_market === 1 ? "day" : "days"} on market`)
    : sold && h.close_date ? `Sold ${new Date(`${h.close_date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
    : h.days_on_market != null && h.standard_status === "Active" ? `${h.days_on_market} days on market` : "";
  return (
    <article className={`hc${hot ? " hot" : ""}`} onMouseEnter={() => onHover?.(h.listing_key)} onMouseLeave={() => onHover?.(null)}>
      <Link href={`/homes/${encodeURIComponent(h.listing_key)}`} className="hc-link" prefetch={false}>
        <div className="hc-photo">
          <Photo src={h.primary_photo_url} alt={addr} eager={eager} />
          <div className="hc-badges">
            {label && <span className={`h-badge ${cls}`}>{label}</span>}
            {h.source === "sample" && <span className="h-badge h-badge-sample">Sample</span>}
          </div>
          {(h.photos_count ?? 0) > 1 && (
            <span className="hc-count" aria-label={`${h.photos_count} photos`}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M21 17l-5-5-8 7" /></svg>
              {h.photos_count}
            </span>
          )}
        </div>
        <div className="hc-info">
          <span className="hc-price">{money(price)}{cut > 0 && <span className="hc-was">↓ {money(cut)}</span>}</span>
          <span className="hc-facts">
            {land
              ? <><b>{h.lot_size_acres ?? "—"}</b> acres · Lot / land</>
              : <><b>{h.bedrooms_total ?? "—"}</b> bd · <b>{h.bathrooms_total_integer ?? "—"}</b> ba{h.living_area ? <> · <b>{Number(h.living_area).toLocaleString()}</b> sq ft</> : null}</>}
          </span>
          <span className="hc-addr">{addr}</span>
        </div>
      </Link>
      {canReact && (
        <button type="button" className={`hc-heart${reaction === "like" ? " on" : ""}${pop ? " pop" : ""}`}
          aria-pressed={reaction === "like"} aria-label={reaction === "like" ? `Remove ${addr} from saved homes` : `Save ${addr}`}
          onClick={() => { if (reaction !== "like") { setPop(true); setTimeout(() => setPop(false), 320); } onReact?.(h.listing_key, "like"); }}>
          <HeartIcon on={reaction === "like"} />
        </button>
      )}
      <div className="hc-foot">
        {tagText ? <span className={`hc-tag${h.open_house ? " open" : ""}`}>{tagText}</span> : <span />}
        {canReact && reaction !== "like" && (
          <button type="button" className="hc-pass" onClick={() => onReact?.(h.listing_key, "pass")}>{reaction === "pass" ? "Show again" : "Not for me"}</button>
        )}
      </div>
      <span className="hc-credit">{h.source === "sample" ? "Sample listing for testing · not a real home" : h.list_office_name ? `Listing courtesy of ${h.list_office_name}` : ""}</span>
    </article>
  );
}
