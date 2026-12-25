import { TZ } from "@/lib/time";

// Small pieces for the client hub's card layout.

export const ZACK_SMS = "sms:+12567835077";
export const ZACK_TEL = "tel:+12567835077";

const centralYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

// Whole days from today (Central time) to that date or time. Negative when it has passed.
export function daysUntil(value: string): number {
  const target = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : centralYmd(new Date(value));
  const [a, b] = [centralYmd(new Date()), target].map((s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); });
  return Math.round((b - a) / 86400000);
}

// Still to come: later today counts, a time that has gone by doesn't. A date with no time (or set to
// midnight Central) is good all day.
export function isAhead(value: string): boolean {
  const n = daysUntil(value);
  return n > 0 || (n === 0 && (!tileParts(value).time || new Date(value).getTime() > Date.now()));
}

export function inWords(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days < 0) return `${-days} days ago`;
  if (days < 14) return `In ${days} days`;
  const weeks = Math.round(days / 7);
  return `In ${weeks} weeks`;
}

// "Dec" / "21" for a calendar tile. Plain dates (closing_on) are read as that calendar day.
export function tileParts(value: string) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
  const tz = /^\d{4}-\d{2}-\d{2}$/.test(value) ? "UTC" : TZ;
  return {
    month: d.toLocaleDateString("en-US", { timeZone: tz, month: "short" }),
    day: d.toLocaleDateString("en-US", { timeZone: tz, day: "numeric" }),
    weekday: d.toLocaleDateString("en-US", { timeZone: tz, weekday: "short" }),
    // A deadline set to midnight Central is a whole-day date (like "closing by Mar 31"), so no time.
    time: /^\d{4}-\d{2}-\d{2}$/.test(value) ? null : (() => { const t = d.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }); return t === "12:00 AM" ? null : t; })(),
  };
}

export function DateTile({ value, strong }: { value: string; strong?: boolean }) {
  const p = tileParts(value);
  return (
    <span className={`c-tile${strong ? " is-strong" : ""}`} aria-hidden="true">
      <span>{p.month}</span><b>{p.day}</b>
    </span>
  );
}

export function greeting(): string {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

// The street line and the rest, so the card can show the street big and the town smaller.
// A buy deal still searching has a stand-in like "Next home (search in progress)" with no street
// number. Clients should see "Your next home", not the note Zack typed for himself.
export function isSearchPlaceholder(address: string | null): boolean {
  return !address || !/\d/.test(address);
}

export function splitAddress(address: string | null): [string, string] {
  if (!address) return ["Your home", ""];
  const i = address.indexOf(",");
  return i < 0 ? [address, ""] : [address.slice(0, i).trim(), address.slice(i + 1).trim()];
}

// Shown when a home has no photo yet: a calm navy scene instead of an empty grey box.
// Most real deals start without a photo (the MLS feed or Zack adds one later), so this is
// what many clients see first and it has to look intentional.
// The same calm scene for a land deal: open rolling ground, a tree line and a fence, no house,
// so a client selling or buying a lot never sees a house that isn't there.
export function LandArt() {
  return (
    <svg className="c-art" viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Photo coming soon">
      <defs>
        <linearGradient id="c-sky-l" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#24507C" /><stop offset="1" stopColor="#0E2238" />
        </linearGradient>
        <radialGradient id="c-glow-l" cx=".72" cy=".28" r=".55">
          <stop offset="0" stopColor="#F3C77A" stopOpacity=".45" /><stop offset="1" stopColor="#F3C77A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="225" fill="url(#c-sky-l)" />
      <rect width="400" height="225" fill="url(#c-glow-l)" />
      <circle cx="288" cy="62" r="16" fill="#F6D9A0" opacity=".9" />
      <g fill="#102A45">
        <circle cx="30" cy="150" r="16" /><circle cx="52" cy="146" r="20" /><circle cx="78" cy="152" r="14" />
        <circle cx="330" cy="148" r="18" /><circle cx="356" cy="144" r="22" /><circle cx="384" cy="150" r="16" />
      </g>
      <path d="M0 160 Q90 138 190 152 T400 146 V225 H0Z" fill="#163556" />
      <path d="M0 184 Q120 166 230 178 T400 172 V225 H0Z" fill="#0F2740" />
      <g stroke="#F3C77A" strokeOpacity=".7" strokeWidth="2" strokeLinecap="round">
        <path d="M120 196 v-18 M160 194 v-18 M200 192 v-18 M240 191 v-18 M280 190 v-18" />
        <path d="M118 184 L282 179 M118 191 L282 186" strokeWidth="1.4" />
      </g>
      <path d="M0 200 Q140 190 260 196 T400 194 V225 H0Z" fill="#0B1D30" />
    </svg>
  );
}

export function HomeArt() {
  return (
    <svg className="c-art" viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Photo coming soon">
      <defs>
        <linearGradient id="c-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#24507C" /><stop offset="1" stopColor="#0E2238" />
        </linearGradient>
        <radialGradient id="c-glow" cx=".72" cy=".28" r=".55">
          <stop offset="0" stopColor="#F3C77A" stopOpacity=".45" /><stop offset="1" stopColor="#F3C77A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="225" fill="url(#c-sky)" />
      <rect width="400" height="225" fill="url(#c-glow)" />
      <circle cx="288" cy="62" r="16" fill="#F6D9A0" opacity=".9" />
      <path d="M0 170 Q100 150 200 165 T400 158 V225 H0Z" fill="#163556" />
      <g fill="#0B1D30">
        <path d="M40 182 v-34 l26-20 26 20 v34z" />
        <path d="M300 186 v-28 l22-17 22 17 v28z" />
        <path d="M120 190 v-52 l44-34 44 34 v52z" />
        <path d="M212 190 v-40 l34-26 34 26 v40z" />
      </g>
      <g fill="#F3C77A" opacity=".85">
        <rect x="150" y="150" width="11" height="11" rx="1.5" /><rect x="168" y="150" width="11" height="11" rx="1.5" />
        <rect x="238" y="158" width="9" height="9" rx="1.5" /><rect x="58" y="160" width="8" height="8" rx="1.5" />
      </g>
      <rect x="157" y="168" width="14" height="22" rx="1.5" fill="#24507C" />
      <path d="M0 190 H400 V225 H0Z" fill="#0B1D30" />
    </svg>
  );
}

export function Avatar({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  return <span className={`p-avatar c-av-${size}`} aria-hidden="true">ZY</span>;
}

export function Icon({ d, size = 18 }: { d: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d={d} /></svg>;
}

export const ICON = {
  chat: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  folder: "M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  file: "M6 3h9l4 4v14H6zM14 3v5h5",
  key: "M15 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11.5 12.5L4 20M7 17l2.5 2.5",
  chevron: "M9 5l7 7-7 7",
  check: "M5 12l5 5 9-10",
  clock: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5",
  shield: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
  lock: "M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z",
  search: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM20 20l-4.5-4.5",
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
};

// Every client page carries the client's own name (Zack, Dec 22: "Every client page"):
// "Donna’s RE Dashboard", or "Your RE Dashboard" when we don't have a first name.
export function dashboardName(name: string | null | undefined): string {
  const n = name?.trim();
  return n ? `${n}\u2019s RE Dashboard` : "Your RE Dashboard";
}
