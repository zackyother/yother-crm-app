"use client";
/* eslint-disable @next/next/no-img-element -- pictures here are on the phone itself */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cellOf, actionWords, away, compare, houseNumber, rank, readTyped, type NearHome, type Ranked, type Spot } from "@/lib/snap";
import { offerFor, type OfferDeal } from "@/lib/snap-context";
import { OFFER, say, SNAP, type Who } from "@/lib/snap-wording";
import { ListingCredit, StatusBadge } from "@/components/idx";
import { track } from "@/components/track";
import { money, openLabel } from "../format";
import { Photo } from "../home-card";
import { AskSheet } from "../ask-sheet";
import { CheckSheet, OfferSheet } from "../offer-sheet";
import { homesAround, homesByAddress, snapFacts, type SnapFacts } from "./actions";
import type { Pretend } from "./practice";

export const CAMERA = "M4 8a2 2 0 0 1 2-2h2l1.5-2.5h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z";
const Cam = ({ size = 22 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={CAMERA} /></svg>;

export type KeptPicture = { id: string; listing_key: string; address: string | null };
type Pic = { blob: Blob; url: string };
type Stage =
  | { at: "start" }
  | { at: "looking" }
  | { at: "pick"; list: Ranked[]; how: "place" | "typed"; read?: string; says?: "agree" | "disagree" | "silent" }
  | { at: "found"; home: Ranked; back: Stage }
  | { at: "none"; nearby: Ranked[]; typed: string }
  | { at: "trouble"; why: "denied" | "lost" | "rough" | "typing" };

// The picture is redrawn smaller here. That also drops everything hidden inside the file, like where
// and when it was taken, before it can go anywhere.
async function shrink(file: File): Promise<Pic> {
  const src = await createImageBitmap(file).catch(() => new Promise<HTMLImageElement>((ok, no) => {
    const img = new Image(); img.onload = () => ok(img); img.onerror = no; img.src = URL.createObjectURL(file);
  }));
  const k = Math.min(1, 1600 / Math.max(src.width, src.height));
  const c = document.createElement("canvas");
  c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.82));
  if (!blob) throw new Error("no picture");
  return { blob, url: URL.createObjectURL(blob) };
}

// The first answer from a phone is often rough and sharpens over a few seconds, so take the best one
// within 7 seconds, or the first that's within about 60 feet.
function findSpot(): Promise<Spot | "denied" | "lost"> {
  return new Promise((done) => {
    if (!("geolocation" in navigator)) return done("lost");
    let best: Spot | null = null, over = false, soon: ReturnType<typeof setTimeout> | undefined;
    const end = (v: Spot | "denied" | "lost") => { if (over) return; over = true; navigator.geolocation.clearWatch(id); clearTimeout(soon); done(v); };
    const id = navigator.geolocation.watchPosition((p) => {
      const s = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
      if (!best || s.acc < best.acc) best = s;
      if (s.acc <= 18) return end(best);
      soon ??= setTimeout(() => end(best!), 7000);
    }, (e) => { if (e.code === 1) end("denied"); else if (!best) end("lost"); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 });
    // A phone waits forever while its Allow question sits unanswered, so stop on our own after a while.
    setTimeout(() => end(best ?? "lost"), 30000);
  });
}

export default function Snap({ who, settings, deals, pictures, canSend, isAgent, pretend, idxFooter }: {
  pictures: KeptPicture[]; who: Who; settings: { agent_name: string; brokerage_name: string }; deals: OfferDeal[]; canSend: boolean; isAgent: boolean; pretend: Pretend[] | null; idxFooter: React.ReactNode;
}) {
  const [stage, setStage] = useState<Stage>({ at: "start" });
  const [pic, setPic] = useState<Pic | null>(null);
  const [facts, setFacts] = useState<SnapFacts | null>(null);
  const [kept, setKept] = useState<string | null>(null);         // id of the saved picture for the home on screen
  const [keeping, setKeeping] = useState(false);
  const [sheet, setSheet] = useState<null | "tour" | "offer" | "check">(null);
  const [toast, setToast] = useState("");
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(pictures);
  const [typed, setTyped] = useState("");
  const [practice, setPractice] = useState("");                   // the stand-in's line, test site only
  const around = useRef<Ranked[]>([]);                            // homes in this area, for a house number typed on its own
  const nearby = useRef<Ranked[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const run = useRef(0);                                          // a newer try makes an older answer moot
  const wait = useRef(false);                                     // test site: take the picture, then pick where to pretend to stand
  const top = useRef<HTMLHeadingElement>(null);
  const S = (l: string, more?: Record<string, string>) => say(l, who, more);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 2800); };

  // Each step starts at the top, with the heading read out for people using a screen reader.
  useEffect(() => { if (stage.at !== "start") { window.scrollTo({ top: 0 }); top.current?.focus({ preventScroll: true }); } }, [stage]);
  useEffect(() => () => { if (pic) URL.revokeObjectURL(pic.url); }, [pic]);

  async function locate(p?: Pretend) {
    const mine = ++run.current;
    setErr(""); setPractice(""); setStage({ at: "looking" });
    const spot = p ? await new Promise<Spot | "denied">((ok) => setTimeout(() => ok(p.spot), 900)) : await findSpot();
    if (mine !== run.current) return;
    if (spot === "denied" || spot === "lost") return setStage({ at: "trouble", why: spot });
    const homes = await homesAround(cellOf(spot)).catch(() => null);
    if (mine !== run.current) return;
    if (!homes) { setErr(SNAP.offline); return setStage({ at: "start" }); }
    const r = rank(spot, homes);
    around.current = homes.map((h) => ({ ...h, feet: null }));
    nearby.current = r.nearby;
    if (r.rough) return setStage({ at: "trouble", why: "rough" });
    if (!r.here.length) return setStage({ at: "none", nearby: r.nearby, typed: "" });
    if (p) setPractice(p.reads ? `Practice: pretending the picture reader saw number ${p.reads}. It isn't reading your picture yet.` : "Practice: pretending the picture reader found no number. It isn't reading your picture yet.");
    const c = compare(r.here, p?.reads ? { number: p.reads } : null);
    setStage({ at: "pick", list: c.list, how: "place", says: c.says, read: p?.reads });
  }

  async function onPicture(f: File | undefined) {
    if (!f) return;
    setErr("");
    try { setPic(await shrink(f)); } catch { return setErr(SNAP.badPicture); }
    if (wait.current) wait.current = false; else locate();
  }

  async function find(e: React.FormEvent) {
    e.preventDefault();
    const text = typed.trim();
    const t = readTyped(text);
    if (!text) return;
    setErr("");
    if (t.number && !t.street) {
      const hits = around.current.filter((h) => houseNumber(h.address) === t.number);
      if (hits.length) return setStage({ at: "pick", list: hits, how: "typed" });
      return setErr(SNAP.needStreet);
    }
    const mine = ++run.current;
    setStage({ at: "looking" });
    const hits = await homesByAddress(text).catch(() => null);
    if (mine !== run.current) return;
    if (!hits) { setErr(SNAP.offline); return setStage({ at: "start" }); }
    setStage(hits.length ? { at: "pick", list: hits.map((h: NearHome) => ({ ...h, feet: null })), how: "typed" } : { at: "none", nearby: [], typed: text });
  }

  function choose(h: Ranked, back: Stage) {
    setFacts(null); setKept(null);
    setStage({ at: "found", home: h, back });
    if (!isAgent) track("listing", h.key);
    snapFacts(h.key).then((f) => { setFacts(f); if (f?.picture) setKept(f.picture); }).catch(() => null);
  }

  async function keep(h: Ranked) {
    if (!pic) return;
    const key = h.key;
    setKeeping(true);
    const res = await fetch(`/api/homes/picture?key=${encodeURIComponent(key)}`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: pic.blob }).catch(() => null);
    const out = res?.ok ? ((await res.json()) as { id: string }) : null;
    setKeeping(false);
    if (!out) return flash(SNAP.keepFail);
    setKept(out.id);
    setSaved((cur) => [{ id: out.id, listing_key: key, address: address(h) }, ...cur.filter((x) => x.listing_key !== key)]);
  }
  async function drop(id: string) {
    const res = await fetch(`/api/homes/picture/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return flash(SNAP.offline);
    setKept((k) => (k === id ? null : k));
    setSaved((cur) => cur.filter((x) => x.id !== id));
  }
  const restart = () => { run.current++; setPic(null); setErr(""); setTyped(""); setPractice(""); setStage({ at: "start" }); };

  const address = (h: NearHome) => [h.address, h.city].filter(Boolean).join(", ");
  const line = (h: NearHome) => (h.land ? `${h.acres ?? "—"} acres` : [h.beds != null && `${h.beds} bd`, h.baths != null && `${h.baths} ba`, h.sqft && `${h.sqft.toLocaleString()} sq ft`].filter(Boolean).join(" · "));

  const typeBox = (label: string) => (
    <form className="sn-type" onSubmit={find}>
      <label htmlFor="sn-addr">{label}</label>
      <div><input id="sn-addr" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={SNAP.typeLike} autoComplete="off" enterKeyHint="search" maxLength={120} /><button type="submit" disabled={!typed.trim()}>Find</button></div>
      {err && <p className="err" role="alert">{err}</p>}
    </form>
  );
  const row = (h: Ranked, back: Stage) => (
    <li key={h.key}>
      <button type="button" className="sn-home" onClick={() => choose(h, back)}>
        <span className="sn-ph"><Photo src={h.photo} alt="" eager /></span>
        <span className="sn-t">
          <b>{h.address}</b>
          <span>{money(h.price)} · {line(h)}</span>
          <span className="sn-tags">{h.numberMatch && <em className="ok">{SNAP.match}</em>}{h.status !== "Active" && <StatusBadge status={h.status} />}{away(h.feet) && <em>{away(h.feet)}</em>}</span>
          <ListingCredit office={h.office} sample={h.sample} />
        </span>
        <span className="sn-go" aria-hidden="true">›</span>
      </button>
    </li>
  );
  const mine = pic && <figure className="sn-mine"><img src={pic.url} alt={SNAP.yours} /><figcaption>{SNAP.yours}</figcaption></figure>;

  return (<>
    <header className="sn-top">
      {stage.at === "start" ? <Link href="/homes">‹ Homes</Link> : <button type="button" onClick={restart}>‹ Start over</button>}
      <b>{SNAP.title}</b><span />
    </header>
    <main className="sn-main">
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; onPicture(f); }} />

      {stage.at === "start" && (<>
        <section className="p-card sn-hello">
          <div className="sn-art" aria-hidden="true"><svg viewBox="0 0 200 120"><path className="f" d="M28 34V18h18M172 34V18h-18M28 86v16h18M172 86v16h-18" /><path className="h" d="M62 62l38-30 38 30v34a3 3 0 0 1-3 3H65a3 3 0 0 1-3-3z" /><path className="d" d="M91 99V77h18v22M72 70h11v11H72zM117 70h11v11h-11z" /></svg></div>
          <h1>{SNAP.hello}</h1>
          <p>{SNAP.helloSub}</p>
          <div className="sn-phone">
            <button type="button" className="sn-take" onClick={() => { wait.current = false; input.current?.click(); }}><Cam />{SNAP.take}</button>
            <button type="button" className="link sn-skip" onClick={() => locate()}>{SNAP.skip}</button>
            <p className="sn-fine">{SNAP.where}</p>
            <p className="sn-fine sn-safe">{SNAP.safe}</p>
          </div>
          <p className="p-note sn-pc">{SNAP.computer}</p>
        </section>
        <section className="p-card">{typeBox(SNAP.typeLabel)}</section>
        {!!saved.length && (
          <section className="p-card"><h2>{SNAP.gallery}</h2>
            <ul className="sn-kept">{saved.map((x) => (
              <li key={x.id}><Link href={`/homes/${encodeURIComponent(x.listing_key)}`} prefetch={false}><img src={`/api/homes/picture/${x.id}`} alt="" loading="lazy" /><span>{x.address?.split(",")[0] ?? "Home"}</span></Link>
                <button type="button" className="link" onClick={() => drop(x.id)} aria-label={`Delete your picture of ${x.address ?? "this home"}`}>Delete</button></li>
            ))}</ul>
          </section>
        )}
        {pretend && (
          <details className="p-card sn-try" open>
            <summary>Try it from your desk (test site only)</summary>
            <p className="p-sub">Pick where to pretend you&rsquo;re standing. The homes are samples.</p>
            <div>{pretend.map((p) => <button key={p.label} type="button" onClick={() => locate(p)}>{p.label}</button>)}</div>
            {mine ?? <button type="button" className="link" onClick={() => { wait.current = true; input.current?.click(); }}>Add a picture of any house first</button>}
          </details>
        )}
      </>)}

      {stage.at === "looking" && (
        <section className="p-card sn-wait" role="status">
          {mine}
          <h1 ref={top} tabIndex={-1}><i aria-hidden="true" />{SNAP.looking}</h1>
          <p>{SNAP.lookingSub}</p>
          <button type="button" className="p-btn2" onClick={() => { run.current++; setStage({ at: "trouble", why: "typing" }); }}>{SNAP.typeInstead}</button>
        </section>
      )}

      {stage.at === "pick" && (() => {
        const sure = stage.says === "agree" && stage.how === "place";
        const list = sure ? stage.list.slice(0, 1) : stage.list.slice(0, 5);
        return (
          <section className="p-card sn-pick">
            {mine}
            <h1 ref={top} tabIndex={-1}>{list.length === 1 ? SNAP.one : SNAP.many}</h1>
            <p>{stage.how === "typed" ? (list.length === 1 ? SNAP.typedOne : SNAP.typed) : sure ? S(SNAP.read, { n: stage.read! }) : stage.says === "disagree" ? S(SNAP.readMiss, { n: stage.read! }) : list.length === 1 ? SNAP.checkOne : SNAP.check}</p>
            {practice && <p className="sn-practice">{practice}</p>}
            <ul className="sn-list">{list.map((h) => row(h, stage))}</ul>
            {sure && stage.list.length > 1 && <button type="button" className="p-btn2" onClick={() => setStage({ ...stage, says: "silent" })}>{SNAP.others}</button>}
            <button type="button" className="p-btn2" onClick={() => setStage({ at: "none", nearby: stage.how === "typed" ? [] : nearby.current, typed: stage.how === "typed" ? typed.trim() : "" })}>{list.length === 1 ? SNAP.notThis : SNAP.none}</button>
          </section>
        );
      })()}

      {stage.at === "none" && (<>
        <section className="p-card sn-none">
          {mine}
          <h1 ref={top} tabIndex={-1}>{SNAP.notListed}</h1>
          <p>{S(SNAP.notListedSub)}</p>
          <button type="button" className="p-btn" onClick={() => setSheet("check")}>{S(SNAP.askCheck)}</button>
          <button type="button" className="p-btn2" onClick={restart}>{SNAP.again}</button>
        </section>
        <section className="p-card">{typeBox(SNAP.typeLabel)}</section>
        {!!stage.nearby.length && <section className="p-card"><h2>{SNAP.nearby}</h2><ul className="sn-list">{stage.nearby.map((h) => row(h, stage))}</ul></section>}
      </>)}

      {stage.at === "trouble" && (
        <section className="p-card sn-none">
          {mine}
          <h1 ref={top} tabIndex={-1}>{SNAP[stage.why]}</h1>
          <p>{SNAP[`${stage.why}Sub`]}</p>
          {typeBox(SNAP.typeHint)}
          <button type="button" className="p-btn2" onClick={() => locate()}>{SNAP.again}</button>
        </section>
      )}

      {stage.at === "found" && (() => {
        const h = stage.home, w = actionWords(h.status);
        const ctx = offerFor({ listing_key: h.key, address: h.address, agent: h.agent, office: h.office }, deals, settings, who, w.backup);
        const rows: [string, string | null][] = [
          ["Price per sq ft", !h.land && h.price && h.sqft ? `$${Math.round(h.price / h.sqft)}` : null],
          ["Year built", facts?.year?.toString() ?? null],
          ["Lot", facts?.lot ? `${facts.lot} acres` : null],
          ["Time on market", facts && h.status !== "Coming Soon" && facts.days != null ? `${facts.days} ${facts.days === 1 ? "day" : "days"}` : null],
          ["Neighborhood", facts?.area ?? null],
          [`${who.mls} #`, facts?.mls ?? null],
        ];
        return (<>
          <section className="p-card sn-found">
            <div className={`sn-two${pic ? " both" : ""}`}>
              <figure><span className="sn-big"><Photo src={h.photo} alt={address(h)} eager /></span>{pic && <figcaption>{SNAP.theirs}</figcaption>}</figure>
              {pic && <figure><img src={pic.url} alt={SNAP.yours} /><figcaption>{SNAP.yours}</figcaption></figure>}
            </div>
            <div className="hd-tags"><StatusBadge status={h.status} />{h.sample && <span className="h-badge h-badge-sample">Sample</span>}{facts?.open && <span className="h-badge">{openLabel(facts.open)}</span>}</div>
            <h1 ref={top} tabIndex={-1} className="sn-addr">{address(h)}</h1>
            <span className="hd-price">{money(h.price)}</span>
            <span className="sn-line">{line(h)}</span>
            <ListingCredit office={h.office} agent={h.agent} sample={h.sample} />
            {ctx.theirs ? <Link className="p-btn" href="/deal">Open your page for this home</Link> : (
              <div className="sn-acts">
                <button type="button" className="sn-in" onClick={() => setSheet("tour")}>{w.tour}</button>
                <button type="button" onClick={() => setSheet("offer")}>{w.offer}</button>
              </div>
            )}
            <div className="hd-facts">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
            <Link className="p-btn2" href={`/homes/${encodeURIComponent(h.key)}`}>{SNAP.more}</Link>
            {pic && canSend && (kept
              ? <div className="sn-keep"><span><b>✓ {SNAP.kept}</b></span><button type="button" className="link" onClick={() => drop(kept)}>{SNAP.remove}</button></div>
              : <div className="sn-keep"><span><b>{SNAP.onPhone}</b><span className="p-sub">{S(SNAP.keepSub)}</span></span><button type="button" className="sn-keepb" disabled={keeping} onClick={() => keep(h)}>{keeping ? "Saving…" : SNAP.keep}</button></div>)}
          </section>
          <button type="button" className="link sn-back" onClick={() => setStage(stage.back)}>‹ {SNAP.notThis}</button>
          {sheet === "offer" && <OfferSheet who={who} canSend={canSend} listingKey={h.key} address={address(h)} backup={w.backup} notes={ctx.notes} fine={ctx.fine} onClose={() => setSheet(null)} onSent={() => flash(S(OFFER.sent))} />}
          {sheet === "tour" && <AskSheet listingKey={h.key} address={address(h)} tour onClose={() => setSheet(null)} onSent={() => flash(S(OFFER.sent))} />}
        </>);
      })()}
      {sheet === "check" && <CheckSheet who={who} canSend={canSend} typed={stage.at === "none" ? stage.typed : ""} onClose={() => setSheet(null)} onSent={() => flash(S(OFFER.sent))} />}
      {(stage.at === "pick" || stage.at === "found" || (stage.at === "none" && !!stage.nearby.length)) && idxFooter}
    </main>
    {toast && <div className="hs-toast" role="status">{toast}</div>}
  </>);
}
