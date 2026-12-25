"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import "leaflet/dist/leaflet.css";
import { setReaction } from "../actions";
import { AskSheet } from "../ask-sheet";
import { lastSearch, notePick } from "../kept";
import { OfferSheet } from "../offer-sheet";
import { SNAP, type Who } from "@/lib/snap-wording";
import { HeartIcon } from "../home-card";
import { CREDIT, TILES } from "../search-map";

type Photo = { url: string; caption: string | null };

// Photos: swipe on a phone, a big photo plus four on a computer; tap any for full screen.
export function Gallery({ photos, address, listingKey, reaction: r0, canReact }: { photos: Photo[]; address: string; listingKey: string; reaction: "like" | "pass" | null; canReact: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const [n, setN] = useState(0);
  const [reaction, setR] = useState(r0);
  const [copied, setCopied] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const [back, setBack] = useState("/homes");
  useEffect(() => setBack(lastSearch()), []);

  async function heart() {
    const prev = reaction;
    const next = prev === "like" ? null : "like";
    setR(next); notePick(listingKey, next);
    const out = await setReaction(listingKey, next).catch(() => "x" as const);
    if (out === "x") { setR(prev); notePick(listingKey, prev); }
  }
  async function share() {
    const url = window.location.href.split("?")[0];
    if (navigator.share) { navigator.share({ title: address, url }).catch(() => null); return; }
    await navigator.clipboard?.writeText(url).catch(() => null);
    setCopied(true); setTimeout(() => setCopied(false), 1800);
  }
  const img = (p: Photo, i: number, eager = false) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.url} alt={p.caption ? `${address}: ${p.caption}` : `${address}, photo ${i + 1}`} loading={eager ? "eager" : "lazy"} decoding="async" />
  );

  return (
    <div className="hd-gal">
      <div className="hd-strip" ref={strip} onScroll={(e) => { const el = e.currentTarget; setN(Math.round(el.scrollLeft / el.clientWidth)); }}>
        {photos.map((p, i) => <button key={i} type="button" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${photos.length}`}>{img(p, i, i === 0)}</button>)}
      </div>
      <div className="hd-grid">
        {photos.slice(0, 5).map((p, i) => (
          <button key={i} type="button" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${photos.length}`}>
            {img(p, i, i === 0)}
            {i === Math.min(4, photos.length - 1) && photos.length > 1 && <span className="hd-all">See all {photos.length} photos</span>}
          </button>
        ))}
      </div>
      <Link href={back} className="h-back" aria-label="Back to search">‹ Search</Link>
      <div className="hd-acts">
        <button type="button" onClick={share} aria-label={copied ? "Link copied" : "Share this home"}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v13M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></svg>
        </button>
        {canReact && (
          <button type="button" className={reaction === "like" ? "on" : ""} aria-pressed={reaction === "like"} onClick={heart} aria-label={reaction === "like" ? "Remove from saved homes" : "Save this home"}>
            <HeartIcon on={reaction === "like"} />
          </button>
        )}
      </div>
      {photos.length > 1 && <span className="hd-n">{n + 1} / {photos.length}</span>}
      {copied && <div className="hs-toast" role="status">Link copied</div>}
      {open != null && <Lightbox photos={photos} start={open} address={address} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Lightbox({ photos, start, address, onClose }: { photos: Photo[]; start: number; address: string; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(start);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollLeft = start * el.clientWidth;
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const go = (d: number) => { const el = ref.current; if (el) el.scrollBy({ left: d * el.clientWidth, behavior: "smooth" }); };
  return (
    <div className="hd-lb" role="dialog" aria-modal="true" aria-label="Photos">
      <div className="hd-lb-top"><span>{i + 1} of {photos.length}</span><button type="button" onClick={onClose} aria-label="Close photos">×</button></div>
      <div className="hd-lb-strip" ref={ref} onScroll={(e) => { const el = e.currentTarget; setI(Math.round(el.scrollLeft / el.clientWidth)); }}>
        {photos.map((p, n) => (
          <figure key={n}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt={p.caption ? `${address}: ${p.caption}` : `${address}, photo ${n + 1}`} loading={Math.abs(n - start) < 2 ? "eager" : "lazy"} />
            {p.caption && <figcaption>{p.caption}</figcaption>}
          </figure>
        ))}
      </div>
      <button type="button" className="hd-lb-nav prev" onClick={() => go(-1)} aria-label="Previous photo">‹</button>
      <button type="button" className="hd-lb-nav next" onClick={() => go(1)} aria-label="Next photo">›</button>
    </div>
  );
}

// "Ask Zack about this home" and "Request a tour": sticky at the bottom on a phone, in the side
// column on a computer. Plus "Not for me", which tells Zack and hides the home from searches.
// `offer` is null when there's nothing to offer on (sold, their own sale, or the home they're already buying).
export function AskButtons({ listingKey, address, canAsk, sold, reaction: r0, canReact, offer }: { listingKey: string; address: string; canAsk: boolean; sold: boolean; reaction: "like" | "pass" | null; canReact: boolean; offer?: { who: Who; backup: boolean; label: string; notes: string[]; fine: string[] } | null }) {
  const [sheet, setSheet] = useState<null | "question" | "tour" | "offer">(null);
  const [toast, setToast] = useState("");
  const [reaction, setR] = useState(r0);
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(""), 2600); };
  const text = (body: string) => `sms:+12567835077?&body=${encodeURIComponent(body)}`;
  async function pass() {
    const prev = reaction;
    const next = prev === "pass" ? null : "pass";
    setR(next); notePick(listingKey, next);
    const out = await setReaction(listingKey, next).catch(() => "x" as const);
    if (out === "x") { setR(prev); notePick(listingKey, prev); say("That didn't save. Check your connection."); } else say(prev === "pass" ? "It's back in your searches." : "Hidden from your searches. Zack will know it's not for you.");
  }
  return (
    <>
      <div className={`hd-cta${offer ? " has-offer" : ""}`}>
        {canAsk ? (<>
          <button type="button" className="hs-ghost" onClick={() => setSheet("question")}><span className="hd-lg">Ask Zack about this home</span><span className="hd-sm">Ask Zack</span></button>
          {!sold && <button type="button" onClick={() => setSheet("tour")}>Request a tour</button>}
        </>) : (<>
          <a className="p-btn2" href={text(`Question about ${address}: `)}><span className="hd-lg">Ask Zack about this home</span><span className="hd-sm">Ask Zack</span></a>
          {!sold && <a className="p-btn" href={text(`I'd like to see ${address}. `)}>Request a tour</a>}
        </>)}
        {offer && <button type="button" className="hd-offer" onClick={() => setSheet("offer")}>{offer.label}</button>}
        {canReact && <button type="button" className="hc-pass" onClick={pass}>{reaction === "pass" ? "Show this home again" : "Not for me"}</button>}
      </div>
      {sheet === "offer" && offer && <OfferSheet who={offer.who} canSend={canAsk} listingKey={listingKey} address={address} backup={offer.backup} notes={offer.notes} fine={offer.fine} onClose={() => setSheet(null)} onSent={() => say("Sent. Zack will get back to you soon.")} />}
      {sheet && sheet !== "offer" && <AskSheet listingKey={listingKey} address={address} tour={sheet === "tour"} onClose={() => setSheet(null)} onSent={() => say("Sent. Zack will get back to you soon.")} />}
      {toast && <div className="hs-toast" role="status">{toast}</div>}
    </>
  );
}

// The picture a client took in front of this home and chose to keep. Kept apart from the listing's photos.
export function MyPicture({ id, agent }: { id: string; agent: string }) {
  const [gone, setGone] = useState(false);
  const [err, setErr] = useState("");
  if (gone) return null;
  async function drop() {
    const res = await fetch(`/api/homes/picture/${id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) setGone(true); else setErr(SNAP.offline);
  }
  return (
    <section className="p-card sn-saved">
      <h2>{SNAP.yours}</h2>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/homes/picture/${id}`} alt="The picture you took of this home" loading="lazy" />
      <div className="p-row"><span className="p-sub">Only you and {agent} can see this.</span><button type="button" className="link" onClick={drop}>{SNAP.remove}</button></div>
      {err && <p className="err" role="alert">{err}</p>}
    </section>
  );
}

export function MiniMap({ lat, lng }: { lat: number; lng: number }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let gone = false;
    (async () => {
      const L = await import("leaflet");
      if (gone || !el.current) return;
      map = L.map(el.current, { scrollWheelZoom: false, dragging: !L.Browser.mobile, zoomControl: true }).setView([lat, lng], 14);
      L.tileLayer(TILES, { attribution: CREDIT, maxZoom: 19 }).addTo(map);
      L.marker([lat, lng], { icon: L.divIcon({ className: "", html: '<span class="hs-pin sel">●</span>', iconSize: [0, 0] }) }).addTo(map);
    })();
    return () => { gone = true; map?.remove(); };
  }, [lat, lng]);
  return <div ref={el} className="hd-minimap" role="img" aria-label="Map showing where this home is" />;
}

// Rough monthly payment, principal and interest only, labeled as an estimate. The rate is an
// example the client can change; it is never presented as today's rate.
export function Payment({ price }: { price: number }) {
  const [down, setDown] = useState(10);
  const [rate, setRate] = useState("6.5");
  const [years, setYears] = useState(30);
  const r = Number(rate) / 100 / 12;
  const loan = price * (1 - down / 100);
  const n = years * 12;
  const pi = r > 0 ? (loan * r) / (1 - Math.pow(1 + r, -n)) : loan / n;
  return (
    <section className="p-card hd-pay">
      <h2>Estimated payment</h2>
      <span className="hd-pay-big">{Number.isFinite(pi) ? `$${Math.round(pi).toLocaleString()}/mo` : "—"}</span>
      <div className="hs-two">
        <label>Down payment<select value={down} onChange={(e) => setDown(Number(e.target.value))}>{[0, 3.5, 5, 10, 15, 20, 25].map((d) => <option key={d} value={d}>{d}% (${Math.round(price * d / 100).toLocaleString()})</option>)}</select></label>
        <label>Interest rate (%)<input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))} /></label>
        <label>Loan length<select value={years} onChange={(e) => setYears(Number(e.target.value))}>{[30, 20, 15].map((y) => <option key={y} value={y}>{y} years</option>)}</select></label>
      </div>
      <p className="p-fine">An estimate only: principal and interest, before taxes, insurance and HOA dues. The rate is an example, so change it to one you&rsquo;ve been quoted. A lender can give you real numbers, and Zack can recommend one.</p>
    </section>
  );
}
