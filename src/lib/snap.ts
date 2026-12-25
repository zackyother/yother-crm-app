// "Snap a home": works out which listed home someone is standing in front of.
//
// How it decides: the phone's location finds the closest listed homes, the picture picks among them
// (its house number), and the person confirms with a tap. When the two don't agree they choose from the
// closest few. It never opens a home on a guess: a phone is often off by a house or two, and a
// listing's map point can sit at the back of the lot.
//
// Privacy: the phone sends only the grid square it's in (about half a mile across). The site answers
// with the listed homes in and around that square, and the phone sorts them itself, so the exact spot
// never leaves the phone and nothing about it is saved.
//
// Everything here is plain math and text (no network, no browser), so scripts/check-snap.mjs can test it.

export type Spot = { lat: number; lng: number; acc: number };      // acc = how far off the phone says it may be, in meters
export type Cell = { la: number; lo: number };
export type NearHome = {
  key: string; address: string; city: string | null; zip: string | null;
  price: number | null; beds: number | null; baths: number | null; sqft: number | null; acres: number | null; land: boolean;
  status: string | null; photo: string | null; lat: number | null; lng: number | null;
  office: string | null; agent: string | null; sample: boolean;
};
export type Ranked = NearHome & { feet: number | null; numberMatch?: boolean };

const STEP = 100;                               // grid squares per degree
export const cellOf = (s: Pick<Spot, "lat" | "lng">): Cell => ({ la: Math.floor(s.lat * STEP), lo: Math.floor(s.lng * STEP) });
export const goodCell = (c: Cell) => Number.isInteger(c?.la) && Number.isInteger(c?.lo) && Math.abs(c.la) <= 90 * STEP && Math.abs(c.lo) <= 180 * STEP;
// The square plus one square on every side, so a home just over the line is never missed.
export const boxOf = (c: Cell) => ({ s: (c.la - 1) / STEP, n: (c.la + 2) / STEP, w: (c.lo - 1) / STEP, e: (c.lo + 2) / STEP });

export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
const FT = 3.28084;

// How far out "right here" reaches: the street and front yard, plus whatever the phone may be off by.
export const reach = (acc: number) => Math.min(250, Math.max(90, 60 + 1.5 * acc));
export const ROUGH = 250;                       // past this many meters off, distance can't tell homes apart
const NEARBY = 1000;

export const houseNumber = (address: string | null | undefined) => (address ?? "").trim().match(/^(\d+)[A-Za-z]?\b/)?.[1] ?? null;

// Homes right here (closest first), then other listed homes within a short walk or drive.
export function rank(spot: Spot, homes: NearHome[]): { here: Ranked[]; nearby: Ranked[]; rough: boolean } {
  const all: Ranked[] = homes.filter((h) => h.lat != null && h.lng != null)
    .map((h) => ({ ...h, feet: metersBetween(spot, { lat: Number(h.lat), lng: Number(h.lng) }) * FT }))
    .sort((a, b) => a.feet! - b.feet!);
  if (!(spot.acc <= ROUGH)) return { here: [], nearby: [], rough: true };
  const r = reach(spot.acc) * FT;
  return { here: all.filter((h) => h.feet! <= r).slice(0, 8), nearby: all.filter((h) => h.feet! > r && h.feet! <= NEARBY * FT).slice(0, 3), rough: false };
}

// A house number (typed, or read from the picture once that's on) moves its home to the top. It
// never hides the others: a number can be misread.
export function withNumber(list: Ranked[], number: string | null): Ranked[] {
  if (!number) return list;
  const hit = (h: Ranked) => houseNumber(h.address) === number;
  return [...list.filter(hit).map((h) => ({ ...h, numberMatch: true })), ...list.filter((h) => !hit(h))];
}

// What the picture says (a house number on the house, mailbox or sign) next to what the location says.
//   agree    = exactly one listed home right here has that number: show it first and ask them to confirm
//   disagree = a number was read, but no listed home right here has it: show the closest few and say so
//   silent   = nothing could be read: show the closest few
export type Reading = { number: string | null };
export function compare(here: Ranked[], reading: Reading | null): { says: "agree" | "disagree" | "silent"; list: Ranked[] } {
  const n = reading?.number ?? null;
  if (!n) return { says: "silent", list: here };
  const list = withNumber(here, n);
  return { says: list.filter((h) => h.numberMatch).length === 1 ? "agree" : here.some((h) => houseNumber(h.address) === n) ? "silent" : "disagree", list };
}

// "About 150 ft away", never more exact than a phone can be.
export function away(feet: number | null): string | null {
  if (feet == null) return null;
  if (feet <= 100) return "Within about 100 ft";
  if (feet < 1000) return `About ${Math.round(feet / 50) * 50} ft away`;
  return `About ${Math.max(0.2, Math.round(feet / 528) / 10)} mi away`;
}

// Typed text -> what to look up. "515", "515 Magnolia" and "515 magnolia crest drive, huntsville" all work.
export function readTyped(text: string): { number: string | null; street: string | null } {
  const t = text.replace(/[^\w\s,.#-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  const street0 = t.split(",")[0].replace(/[.#_-]/g, " ").trim();
  const m = street0.match(/^(\d{1,6})[A-Za-z]?(?:\s+(.*))?$/);
  const words = (m ? m[2] ?? "" : street0).split(/\s+/).filter(Boolean);
  // Drop a last word like "drive" so "Dr" and "Drive" both match, and a first one like "N" stays.
  const ends = /^(st|street|dr|drive|rd|road|ln|lane|ct|court|cir|circle|blvd|boulevard|ave|avenue|way|pl|place|ter|terrace|trl|trail|pkwy|parkway|cv|cove|loop|pt|point|hwy|highway)$/i;
  while (words.length > 1 && ends.test(words[words.length - 1])) words.pop();
  return { number: m?.[1] ?? null, street: words.join(" ") || null };
}

export const isLive = (status: string | null) => status === "Active" || status === "Coming Soon";
// What the two buttons say, so nothing is offered that the home's status rules out.
export function actionWords(status: string | null): { tour: string; offer: string; backup: boolean } {
  if (status === "Coming Soon") return { tour: "Ask when I can see it", offer: "Start an offer", backup: false };
  if (status === "Pending" || status === "Active Under Contract") return { tour: "Ask to see it", offer: "Backup offer", backup: true };
  return { tour: "See it inside", offer: "Start an offer", backup: false };
}

// ---- Pictures -----------------------------------------------------------------------------------
// The phone redraws a picture before sending it, which already drops hidden details (where and when it
// was taken, the phone's model). This does it again on the server, so it doesn't rest on the browser:
// every hidden-details block (APP1 to APP15 and comments) is cut out of the JPEG. Null = not a JPEG.
export function cleanJpeg(b: Uint8Array): Uint8Array | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }           // padding
    if (m === 0xda) {                             // the picture itself, up to its end mark; anything after is dropped
      let end = -1;
      for (let j = i + 2; j + 1 < b.length; j++) if (b[j] === 0xff && b[j + 1] === 0xd9) { end = j + 2; break; }
      if (end < 0) return null;
      keep.push(b.subarray(i, end));
      const out = new Uint8Array(keep.reduce((n, k) => n + k.length, 0));
      let at = 0;
      for (const k of keep) { out.set(k, at); at += k.length; }
      return out;
    }
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return null;
    if (!((m >= 0xe1 && m <= 0xef) || m === 0xfe)) keep.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return null;
}
