import type { Spot } from "@/lib/snap";

// Test site only: places to pretend you're standing, so the whole thing can be tried from a desk with
// the sample homes. `reads` is what the picture reader would say; the real reader isn't built yet.
export type Pretend = { label: string; spot: Spot | "denied"; reads?: string };
export const PRETEND: Pretend[] = [
  { label: "Two homes close together, 985 in the picture", spot: { lat: 34.7328, lng: -86.5842, acc: 12 }, reads: "985" },
  { label: "Same spot, no number in the picture", spot: { lat: 34.7328, lng: -86.5842, acc: 12 } },
  { label: "The picture says 412, but no 412 is listed there", spot: { lat: 34.7328, lng: -86.5842, acc: 12 }, reads: "412" },
  { label: "A home you're selling yourself", spot: { lat: 34.71612, lng: -86.54512, acc: 9 }, reads: "318" },
  { label: "Homes already under contract", spot: { lat: 34.73685, lng: -86.57372, acc: 10 } },
  { label: "A home that isn't listed", spot: { lat: 34.7349, lng: -86.5815, acc: 10 } },
  { label: "The phone only shares a rough area", spot: { lat: 34.7328, lng: -86.5842, acc: 1800 } },
  { label: "Location turned off", spot: "denied" },
];
