"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { Bounds, Pin } from "@/lib/mls";

// The search map: a price pin for every match, grouped into numbered circles when zoomed out
// (Leaflet + the markercluster plugin, both free). Dragging or zooming tells the page, so the
// list can show only homes in view, the way Zillow does.
//
// Map pictures (tiles) come from OpenStreetMap, free with credit shown, best effort, no guarantee.
// To switch to a paid provider later (MapTiler, Stadia, Mapbox...), set NEXT_PUBLIC_MAP_TILES
// (and NEXT_PUBLIC_MAP_CREDIT) in Vercel; nothing else changes.
export const TILES = process.env.NEXT_PUBLIC_MAP_TILES || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const CREDIT = process.env.NEXT_PUBLIC_MAP_CREDIT || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const HUNTSVILLE: [number, number] = [34.73, -86.62];

const tag = (v: number | null) => (v == null ? "—" : v >= 1e6 ? `$${(v / 1e6).toFixed(v >= 1e7 ? 0 : 2).replace(/\.?0+$/, "")}M` : `$${Math.round(v / 1000)}K`);
const tone = (s: string | null) => (s === "Coming Soon" ? " soon" : s === "Pending" || s === "Active Under Contract" ? " pend" : s === "Closed" ? " sold" : "");

type Props = {
  pins: Pin[];
  liked: Set<string>;
  selected: string | null;
  hot: string | null;
  fitKey: string;                    // changes when a new search should re-center the map
  onSelect: (key: string | null) => void;
  onMove: (b: Bounds) => void;       // only for moves the person made
};

export default function SearchMap({ pins, liked, selected, hot, fitKey, onSelect, onMove }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const st = useRef<{
    L?: typeof import("leaflet");
    map?: import("leaflet").Map;
    group?: import("leaflet").MarkerClusterGroup;
    markers: Map<string, import("leaflet").Marker>;
    pinBy: Map<string, Pin>;
    lastFit: string;
  }>({ markers: new Map(), pinBy: new Map(), lastFit: "" });
  const cb = useRef({ onSelect, onMove });
  cb.current = { onSelect, onMove };
  const live = useRef({ pins, liked, selected, fitKey });
  live.current = { pins, liked, selected, fitKey };

  const icon = (p: Pin, state: { liked: boolean; on: boolean }) => {
    const L = st.current.L!;
    return L.divIcon({
      className: "",
      html: `<span class="hs-pin${tone(p.s)}${state.liked ? " liked" : ""}${state.on ? " sel" : ""}">${tag(p.p)}</span>`,
      iconSize: [0, 0],
    });
  };

  // Set up once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      // The cluster plugin attaches itself to a global L.
      (window as unknown as { L: typeof L }).L = L;
      await import("leaflet.markercluster");
      if (cancelled || !el.current) return;
      const map = L.map(el.current, { zoomControl: true, scrollWheelZoom: true, attributionControl: true, preferCanvas: false });
      L.tileLayer(TILES, { attribution: CREDIT, maxZoom: 19, minZoom: 6 }).addTo(map);
      map.setView(HUNTSVILLE, 10);
      const group = L.markerClusterGroup({
        showCoverageOnHover: false, maxClusterRadius: 48, spiderfyOnMaxZoom: true, disableClusteringAtZoom: 15, chunkedLoading: true,
        iconCreateFunction: (c) => {
          const n = c.getChildCount();
          return L.divIcon({ className: "", html: `<span class="hs-cluster${n >= 100 ? " big" : ""}">${n >= 1000 ? `${Math.round(n / 100) / 10}K` : n}</span>`, iconSize: [0, 0] });
        },
      });
      map.addLayer(group);
      // Only moves the person makes (drag, pinch, wheel, +/-) narrow the list; the map's own
      // re-centering and resizing never do.
      let touched = false;
      for (const ev of ["pointerdown", "wheel", "touchstart", "keydown"]) el.current.addEventListener(ev, () => { touched = true; }, { passive: true });
      map.on("moveend", () => {
        if (!touched) return;
        touched = false;
        const b = map.getBounds();
        cb.current.onMove({ n: b.getNorth(), s: b.getSouth(), e: b.getEast(), w: b.getWest() });
      });
      map.on("click", () => cb.current.onSelect(null));
      st.current = { ...st.current, L, map, group };
      // Size can change when the list/map switch shows the map for the first time.
      // The map can start hidden (phone list view). When it first gets a size, fit the pins again.
      let wasHidden = el.current.clientWidth === 0;
      new ResizeObserver(() => {
        map.invalidateSize();
        if (wasHidden && el.current && el.current.clientWidth > 0) { wasHidden = false; st.current.lastFit = ""; draw(); }
        else if (el.current && el.current.clientWidth === 0) wasHidden = true;
      }).observe(el.current);
      draw();
    })();
    return () => { cancelled = true; st.current.map?.remove(); st.current = { markers: new Map(), pinBy: new Map(), lastFit: "" }; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const { L, map, group } = st.current;
    if (!L || !map || !group) return;
    const { pins, liked, selected, fitKey } = live.current;
    group.clearLayers();
    st.current.markers = new Map();
    st.current.pinBy = new Map(pins.map((p) => [p.k, p]));
    const layers = pins.map((p) => {
      const m = L.marker([p.a, p.o], { icon: icon(p, { liked: liked.has(p.k), on: p.k === selected }), keyboard: true, title: tag(p.p), riseOnHover: true });
      m.on("click", (e) => { L.DomEvent.stopPropagation(e); cb.current.onSelect(p.k); });
      st.current.markers.set(p.k, m);
      return m;
    });
    group.addLayers(layers);
    if (st.current.lastFit !== fitKey) {
      st.current.lastFit = fitKey;
      // The assistant's panel sits over the left of the map on a computer: keep the pins clear of it.
      const panel = window.matchMedia("(min-width:900px)").matches ? document.querySelector<HTMLElement>(".as-panel.as-homes") : null;
      if (pins.length) map.fitBounds(L.latLngBounds(pins.map((p) => [p.a, p.o] as [number, number])), { paddingTopLeft: [(panel ? panel.offsetWidth + 16 : 0) + 40, 40], paddingBottomRight: [40, 40], maxZoom: 14 });
      else map.setView(HUNTSVILLE, 10);
    }
  }

  // New results: redraw pins (and re-center for a new search, not for a map move).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { draw(); }, [pins, fitKey]);

  // Hearts, the selected pin and the card being hovered just restyle their own pins.
  useEffect(() => {
    for (const [k, m] of st.current.markers) {
      const p = st.current.pinBy.get(k)!;
      const on = k === selected || k === hot;
      const want = `${liked.has(k)}|${on}`;
      const el2 = m as unknown as { _hsState?: string };
      if (el2._hsState !== want) { el2._hsState = want; m.setIcon(icon(p, { liked: liked.has(k), on })); m.setZIndexOffset(on ? 1000 : 0); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liked, selected, hot, pins]);

  return <div ref={el} className="leaflet-host" style={{ width: "100%", height: "100%" }} role="region" aria-label="Map of homes" />;
}
