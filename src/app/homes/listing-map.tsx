"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export type Pin = { key: string; lat: number; lng: number; label: string; title: string; sub: string; reaction?: string | null };

// Map of the current search. Price tags as pins; tap one to open the home.
// Tiles are OpenStreetMap's; the tile address is one constant, so a paid map service can
// replace it later without touching anything else.
const TILES = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export default function ListingMap({ pins }: { pins: Pin[] }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !el.current) return;
      map = L.map(el.current, { scrollWheelZoom: false, zoomControl: true });
      L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 18 }).addTo(map);
      const pts = pins.map((p) => {
        const icon = L.divIcon({
          className: "",
          html: `<span class="h-pin${p.reaction === "like" ? " liked" : p.reaction === "pass" ? " passed" : ""}">${p.label}</span>`,
          iconSize: [0, 0],
        });
        const m = L.marker([p.lat, p.lng], { icon }).addTo(map!);
        const a = document.createElement("a");
        a.href = `/homes/${encodeURIComponent(p.key)}`;
        a.className = "h-pop";
        a.innerHTML = `<b></b><span></span>`;
        a.querySelector("b")!.textContent = p.title;
        a.querySelector("span")!.textContent = p.sub;
        m.bindPopup(a);
        return [p.lat, p.lng] as [number, number];
      });
      if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 14 });
      else map.setView([34.73, -86.59], 11);
    })();
    return () => { cancelled = true; map?.remove(); };
  }, [pins]);
  return <div ref={el} className="h-map" aria-label="Map of homes" />;
}
