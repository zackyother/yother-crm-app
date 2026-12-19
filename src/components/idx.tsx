import type { MlsSettings } from "@/lib/mls";

// Pieces every listing screen needs under IDX display rules: who listed the home, where the
// data came from, how fresh it is, and whose site this is. Wording comes from mls_settings,
// so a new MLS agreement or a new brokerage is a settings change, not a code change.

export function ListingCredit({ office, agent, sample }: { office: string | null; agent?: string | null; sample?: boolean }) {
  if (!office && !sample) return null;
  return (
    <span className="h-credit">
      {sample ? "Sample listing for testing · not a real home" : `Listing courtesy of ${office}${agent ? ` · ${agent}` : ""}`}
    </span>
  );
}

export function SampleBadge() {
  return <span className="h-badge h-badge-sample">Sample</span>;
}

export function LastUpdated({ at }: { at: string | null }) {
  if (!at) return null;
  const when = new Date(at).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return <span>Listing data last updated {when} CT.</span>;
}

export function IdxFooter({ settings, sampleOnly }: { settings: MlsSettings; sampleOnly?: boolean }) {
  return (
    <footer className="h-idx">
      {sampleOnly && <p><b>These are sample listings for testing.</b> Real homes appear once the {settings.mls_name} feed is connected.</p>}
      <p>{settings.idx_disclaimer}</p>
      <p><LastUpdated at={settings.last_sync_at} /> {settings.agent_name} · {settings.brokerage_name}{settings.brokerage_phone ? ` · ${settings.brokerage_phone}` : ""} · Licensed by the Alabama Real Estate Commission.</p>
    </footer>
  );
}

const STATUS_TONE: Record<string, string> = {
  Active: "h-badge-active", "Coming Soon": "h-badge-soon", Pending: "h-badge-pending",
  "Active Under Contract": "h-badge-pending", Closed: "h-badge-closed",
};

export function StatusBadge({ status }: { status: string | null }) {
  if (!status) return null;
  const label = status === "Active" ? "For sale" : status === "Active Under Contract" ? "Under contract" : status === "Closed" ? "Sold" : status;
  return <span className={`h-badge ${STATUS_TONE[status] ?? ""}`}>{label}</span>;
}

// Photo, or a tidy stand-in when a listing has none yet (sample listings, or a feed delay).
export function ListingPhoto({ url, alt, className = "h-photo" }: { url: string | null; alt: string; className?: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={className} src={url} alt={alt} loading="lazy" />;
  }
  return (
    <div className={`${className} h-photo-empty`} role="img" aria-label={`${alt} (photo coming)`}>
      <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
      </svg>
      <span>Photos coming</span>
    </div>
  );
}
