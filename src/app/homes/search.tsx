"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { criteriaFrom, criteriaToQuery, describeCriteria, FEATURES, HOME_TYPES, SORTS, type Bounds, type Criteria, type ListingCard, type Pin } from "@/lib/mls";
import { AskIcon, AssistantPanel, AssistantTip, Twinkle, useTwinkle, type AssistantInfo } from "@/components/assistant";
import { HomeCard } from "./home-card";
import { deleteSearch, markSearchSeen, rememberSearch, saveSearch, setReaction, type SavedSearch } from "./actions";
import { AskSheet } from "./ask-sheet";
import { keep, recall, type Picks } from "./kept";
import { COMPARE } from "@/lib/compare";

const SearchMap = dynamic(() => import("./search-map"), { ssr: false, loading: () => <div className="hs-map-loading" /> });

const PRICES = [100000, 150000, 200000, 250000, 300000, 350000, 400000, 450000, 500000, 550000, 600000, 700000, 800000, 900000, 1000000, 1250000, 1500000, 2000000];
const tag = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(v % 1e6 ? 2 : 0).replace(/0$/, "")}M` : `$${Math.round(v / 1000)}K`);
type Sheet = null | "price" | "rooms" | "type" | "more" | "saved" | "ask";

export type SearchProps = {
  visit: string;             // names this copy of the page, so going Back can find what they left (kept.ts)
  asked: boolean;            // the address said what to search for, so it becomes their last search
  before: Criteria;          // their last search, for leaving "Saved homes" when that's all the address asked for
  initial: { c: Criteria; view: "list" | "map"; homes: ListingCard[]; total: number; pins: Pin[] };
  picks: Picks;
  saved: SavedSearch[];
  canReact: boolean;
  isAgent: boolean;
  showSold: boolean;
  welcome: { name: string | null } | null;
  dashboard: string | null; // "Donna’s RE Dashboard" for clients; none for Zack
  inventoryEmpty: boolean;
  sampleOnly: boolean;
  idxFooter: React.ReactNode;
  tabs: React.ReactNode;
  theme?: string;
  assistant: AssistantInfo | null;   // null when it's switched off: the page is the same without it
};

const Icon = ({ d, size = 18 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const I = {
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  sliders: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4",
  bookmark: "M6 3h12v18l-6-4-6 4z",
  map: "M9 4l-6 2v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14",
  list: "M8 6h13M8 12h13M8 18h13M3 6h0M3 12h0M3 18h0",
  down: "M6 9l6 6 6-6",
  camera: "M4 8a2 2 0 0 1 2-2h2l1.5-2.5h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
};

// The whole search screen. Everything a client picks lives in the address bar (shareable) and is
// saved on their account a moment later, so they come back to the same search on any device.
export default function HomeSearch(p: SearchProps) {
  const [was] = useState(() => recall(p.visit));   // set when they've come Back to this page
  const at = was ?? p.initial;
  const [c, setC] = useState<Criteria>(at.c);
  const [view, setView] = useState<"list" | "map">(at.view);
  const [homes, setHomes] = useState(at.homes);
  const [total, setTotal] = useState(at.total);
  const [pins, setPins] = useState(at.pins);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState<null | "search" | "more">(null);
  const [again, setAgain] = useState(0);
  const [places, setPlaces] = useState<string[]>([]);
  const [picks, setPicks] = useState<Picks>(was?.picks ?? p.picks);
  const [saved, setSaved] = useState(p.saved);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [peek, setPeek] = useState<ListingCard | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [text, setText] = useState(at.c.area ?? "");
  const [welcome, setWelcome] = useState(was ? null : p.welcome);
  const [fitKey, setFitKey] = useState("start");
  const [asking, setAsking] = useState(false);
  const [tip, setTip] = useState(!!p.assistant?.tip);
  const twinkle = useTwinkle(p.assistant, "homes");
  const closeAsk = useCallback(() => setAsking(false), []);
  // A search the assistant set: the same filters a person would tap, so they can change any of them.
  const applySearch = useCallback((q: string) => { const next = criteriaFrom(Object.fromEntries(new URLSearchParams(q).entries())); setText(next.area ?? ""); setSelected(null); setC(next); }, []);
  const [, start] = useTransition();
  const first = useRef(true);
  const ctl = useRef<AbortController | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const prevNoBounds = useRef(JSON.stringify({ ...at.c, bounds: undefined }));

  const query = useMemo(() => criteriaToQuery(c), [c]);
  const qs = query.toString();
  const liked = useMemo(() => new Set(Object.entries(picks).filter(([, r]) => r === "like").map(([k]) => k)), [picks]);
  const likedCount = liked.size;
  const filterCount = [c.minPrice || c.maxPrice, c.beds || c.baths, c.types?.length, c.minSqft || c.minLot || c.minYear || c.days || c.open || c.cut || c.features?.length || (c.status && c.status !== "")].filter(Boolean).length;

  const say = (m: string) => { setToast(m); setTimeout(() => setToast(""), 2600); };

  // The address for this search. "all" says "everything" out loud: a bare /homes means "my last search".
  const address = (v: "list" | "map") => {
    const url = new URLSearchParams(query);
    if (c.picks) url.set("picks", c.picks);
    if (!url.toString()) url.set("all", "1");
    if (v === "map") url.set("view", "map");
    return `/homes?${url}`;
  };
  // Their last search, kept on their account. "Saved homes" isn't a search, so it never replaces it.
  const remember = () => { if (p.canReact && !c.picks) start(() => { rememberSearch(qs, view).catch(() => null); }); };
  const unsaved = useRef<null | (() => void)>(null);

  // Load results whenever the search changes. `from` is how many they already have: hiding a home moves
  // everything after it up one, so counting pages would skip one. Null means it didn't load; "newer"
  // means a later search took over.
  const load = useCallback(async (crit: Criteria, from: number, withPins: boolean) => {
    ctl.current?.abort();
    const ac = new AbortController();
    ctl.current = ac;
    const q = criteriaToQuery(crit);
    if (crit.picks) q.set("picks", crit.picks);
    q.set("from", String(from));
    if (withPins) q.set("pins", "1");
    const out = await fetch(`/api/homes/search?${q}`, { signal: ac.signal }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    return ac.signal.aborted ? "newer" as const : (out as { homes: ListingCard[]; total: number; pins?: Pin[] } | null);
  }, []);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const noBounds = JSON.stringify({ ...c, bounds: undefined });
    const searchChanged = noBounds !== prevNoBounds.current;
    prevNoBounds.current = noBounds;
    setLoading(true); setFailed(null);
    const t = setTimeout(async () => {
      const out = await load(c, 0, searchChanged);
      if (out === "newer") return;
      setLoading(false);
      if (!out) { prevNoBounds.current = ""; return setFailed("search"); }
      setHomes(out.homes); setTotal(out.total);
      if (out.pins) { setPins(out.pins); if (!c.bounds) setFitKey(qs + (c.picks ?? "")); }
    }, 200);
    // Address bar now; the account a moment later (and only when they stop changing things).
    window.history.replaceState(null, "", address(view));
    unsaved.current = remember;
    const save = setTimeout(() => { unsaved.current = null; remember(); }, 1500);
    return () => { clearTimeout(t); clearTimeout(save); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs, c.picks, again]);
  // Leaving the screen before that moment is up still counts.
  useEffect(() => () => unsaved.current?.(), []);

  const viewFirst = useRef(true);
  useEffect(() => {
    if (viewFirst.current) {
      viewFirst.current = false;
      if (!was && p.asked) remember();
      const url = new URL(window.location.href);
      if (url.searchParams.has("welcome")) { url.searchParams.delete("welcome"); window.history.replaceState(null, "", url); }
      return;
    }
    window.history.replaceState(null, "", address(view));
    remember();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // What they'd come Back to.
  useEffect(() => { keep(p.visit, { c, view, homes, total, pins, picks, url: address(view) }); });

  // Next page when the end of the list comes into view.
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(async (entries) => {
      if (!entries[0].isIntersecting || more || loading || failed || homes.length >= total) return;
      setMore(true);
      // Un-hearted homes stay on the "Saved homes" screen until it reloads, but aren't in its results any more.
      const out = await load(c, c.picks ? homes.filter((h) => picks[h.listing_key] === c.picks).length : homes.length, false);
      setMore(false);
      if (out === "newer") return;
      if (!out) return setFailed("more");
      const fresh = out.homes.filter((x) => !homes.some((y) => y.listing_key === x.listing_key));
      if (fresh.length) setHomes((h) => [...h, ...fresh.filter((x) => !h.some((y) => y.listing_key === x.listing_key))]);
      else setTotal(homes.length);   // some sold or left the search since it was opened: this is all of them
    }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [c, picks, homes, total, more, loading, failed, load]);

  // The tapped pin's card.
  useEffect(() => {
    if (!selected) { setPeek(null); return; }
    const inList = homes.find((h) => h.listing_key === selected);
    if (inList) { setPeek(inList); return; }
    let gone = false;
    fetch(`/api/homes/search?key=${encodeURIComponent(selected)}`).then((r) => r.json()).then((o) => { if (!gone) setPeek(o.homes?.[0] ?? null); }).catch(() => null);
    return () => { gone = true; };
  }, [selected, homes]);

  const update = (patch: Partial<Criteria>) => setC((cur) => ({ ...cur, ...patch }));
  // Out of "Saved homes", back to the search they had.
  const leaveSaved = () => { const rest = { ...c, picks: undefined }, next = Object.values(rest).some(Boolean) ? rest : p.before; setText(next.area ?? ""); setC(next); };

  async function react(key: string, r: "like" | "pass") {
    if (!p.canReact) return;
    const had = picks[key];
    const next = had === r ? null : r;
    setPicks((cur) => { const n = { ...cur }; if (next) n[key] = next; else delete n[key]; return n; });
    if (next === "pass" && !c.picks) { setHomes((h) => h.filter((x) => x.listing_key !== key)); setTotal((t) => t - 1); say("Hidden. Zack will know it's not for you."); }
    if (next === "like") say("Saved to your homes. Zack can see your favorites.");
    const out = await setReaction(key, next).catch(() => "error" as const);
    if (out === "error") { setPicks((cur) => { const n = { ...cur }; if (had) n[key] = had; else delete n[key]; return n; }); say("That didn't save. Check your connection."); }
  }

  async function doSave() {
    const s = await saveSearch(qs).catch(() => null);
    if (s) { setSaved((cur) => [...cur, s]); say("Search saved to your account."); } else say("That didn't save. Try again.");
  }
  // Suggestions for the search box, fetched the first time they tap it.
  const getPlaces = () => { if (!places.length) fetch("/api/homes/search?places=1").then((r) => r.json()).then((o) => setPlaces(o.places ?? [])).catch(() => null); };
  const alreadySaved = saved.some((s) => s.query === new URLSearchParams([...query.entries()].filter(([k]) => k !== "bounds")).toString() || s.query === qs);

  const onMove = useCallback((b: Bounds) => setC((cur) => ({ ...cur, bounds: b })), []);
  const searchArea = (e?: React.FormEvent) => { e?.preventDefault(); update({ area: text.trim() || undefined, bounds: undefined, picks: undefined }); (document.activeElement as HTMLElement | null)?.blur(); };

  const head = c.picks === "like" ? "Your saved homes" : c.picks === "pass" ? "Homes you hid" : describeCriteria(c);
  const priceLabel = c.minPrice || c.maxPrice ? describeCriteria({ minPrice: c.minPrice, maxPrice: c.maxPrice }) : "Price";
  const roomsLabel = c.beds || c.baths ? [c.beds && `${c.beds}+ bd`, c.baths && `${c.baths}+ ba`].filter(Boolean).join(", ") : "Beds & baths";
  const typeLabel = c.types?.length ? (c.types.length === 1 ? HOME_TYPES.find((t) => t.key === c.types![0])?.label : `${c.types.length} home types`) : "Home type";
  const moreCount = [c.minSqft, c.minLot, c.minYear, c.days, c.open, c.cut, c.status, ...(c.features ?? [])].filter(Boolean).length;

  return (
    <div className="p-shell hs" data-view={view} data-theme={p.theme} data-tip={tip && p.assistant ? "" : undefined}>
      <header className="hs-top">
        {p.dashboard && <Link href="/" className="hs-dash">{p.dashboard}</Link>}
        <Link href="/" className="hs-brand"><span className="p-avatar sm" aria-hidden="true">ZY</span><span className="hs-brand-t">{p.dashboard && <span className="c-kicker">{p.dashboard}</span>}<b>Homes</b></span></Link>
        <div className="hs-row">
          <form className={`hs-search${p.inventoryEmpty ? "" : " has-cam"}`} onSubmit={searchArea} role="search">
            <Icon d={I.search} />
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="City, neighborhood or ZIP" aria-label="City, neighborhood or ZIP"
              list="hs-places" enterKeyHint="search" autoComplete="off" onFocus={getPlaces} onBlur={() => { if ((text.trim() || undefined) !== c.area) searchArea(); }} />
            <datalist id="hs-places">{places.map((x) => <option key={x} value={x} />)}</datalist>
            {text && <button type="button" className="hs-x" aria-label="Clear the search box" onClick={() => { setText(""); update({ area: undefined }); }}>×</button>}
            {!p.inventoryEmpty && <Link href="/homes/snap" className="hs-snap" aria-label="Take a picture of a home you're standing in front of" title="Snap a home"><Icon d={I.camera} size={19} /></Link>}
          </form>
          {p.canReact && (
            <button type="button" className={`hs-iconbtn${saved.length ? " on" : ""}`} aria-label={`Saved searches (${saved.length})`} onClick={() => setSheet("saved")}>
              <Icon d={I.bookmark} />{saved.some((s) => s.isNew) && <span className="hs-dot">{saved.reduce((n, s) => n + s.isNew, 0)}</span>}
            </button>
          )}
        </div>
        <div className="hs-chips" role="toolbar" aria-label="Filters">
          {p.assistant && <button type="button" className="hs-chip as-chip" aria-haspopup="dialog" aria-expanded={asking} onClick={() => { setAsking((o) => !o); setTip(false); }}>{twinkle && !asking && <Twinkle />}<AskIcon size={17} />{p.assistant.words.chip}</button>}
          <button type="button" className={`hs-chip${c.minPrice || c.maxPrice ? " on" : ""}`} onClick={() => setSheet("price")}>{priceLabel}<Icon d={I.down} size={14} /></button>
          <button type="button" className={`hs-chip${c.beds || c.baths ? " on" : ""}`} onClick={() => setSheet("rooms")}>{roomsLabel}<Icon d={I.down} size={14} /></button>
          <button type="button" className={`hs-chip${c.types?.length ? " on" : ""}`} onClick={() => setSheet("type")}>{typeLabel}<Icon d={I.down} size={14} /></button>
          <button type="button" className={`hs-chip${moreCount ? " on" : ""}`} onClick={() => setSheet("more")}><Icon d={I.sliders} size={15} />{moreCount ? `More (${moreCount})` : "More"}</button>
          {p.canReact && (
            <button type="button" className={`hs-chip heart${c.picks === "like" ? " on" : ""}`} aria-pressed={c.picks === "like"} onClick={() => (c.picks === "like" ? leaveSaved() : update({ picks: "like" }))}>
              ♥ Saved {likedCount}
            </button>
          )}
          {p.canReact && !c.picks && (filterCount > 0 || c.area || c.bounds) && !alreadySaved && (
            <button type="button" className="hs-chip" onClick={doSave}><Icon d={I.bookmark} size={14} />Save search</button>
          )}
          {(filterCount > 0 || c.area || c.bounds || c.picks) && (
            <button type="button" className="hs-chip" onClick={() => { setText(""); setC({}); }}>Clear all</button>
          )}
        </div>
        {tip && p.assistant && <AssistantTip info={p.assistant} onClose={() => setTip(false)} />}
      </header>

      <div className="hs-body">
        <div className="hs-map">
          <SearchMap pins={pins} liked={liked} selected={selected} hot={hot} fitKey={fitKey} onSelect={setSelected} onMove={onMove} />
          {c.bounds && (
            <div className="hs-area">
              <button type="button" className="hs-area-btn" onClick={() => { update({ bounds: undefined }); setFitKey(`refit${Date.now()}`); }}>
                {loading ? "Searching…" : `${total} in this area`} · Show all ×
              </button>
            </div>
          )}
          {peek && (
            <div className="hs-peek">
              <button type="button" className="hs-peek-x" aria-label="Close" onClick={() => setSelected(null)}>×</button>
              <HomeCard h={peek} reaction={picks[peek.listing_key]} canReact={p.canReact} onReact={react} eager />
            </div>
          )}
        </div>

        <section className="hs-list" aria-live="polite" aria-busy={loading}>
          {p.isAgent && <p className="p-note">You&rsquo;re viewing home search as Zack. Hearts and saved searches belong to signed-in clients.</p>}
          {welcome && <Welcome name={welcome.name} onClose={() => setWelcome(null)} onAsk={() => setSheet("ask")} />}
          {p.inventoryEmpty ? <ComingSoon /> : (<>
            <div className="hs-head">
              <div><b>{loading ? "Searching…" : failed === "search" ? "That search didn’t load" : `${total.toLocaleString()} ${total === 1 ? "home" : "homes"}`}</b><span className="p-sub">{head}</span></div>
              <select className="hs-sort" value={c.sort ?? ""} onChange={(e) => update({ sort: e.target.value || undefined })} aria-label="Sort homes">
                {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </div>
            {p.sampleOnly && <p className="hs-sample">These are sample homes so you can try the search. Real listings appear here once the ValleyMLS feed is connected.</p>}
            {failed === "search" ? <section className="p-card hs-empty"><p>Check your connection, then try again.</p><button type="button" className="p-btn" onClick={() => setAgain(again + 1)}>Try again</button></section>
              : !loading && !homes.length && <NoMatch c={c} onClear={() => { setText(""); setC({}); }} onWiden={() => update({ bounds: undefined, area: undefined })} />}
            {c.picks === "like" && !loading && Math.min(likedCount, total) > 1 && (
              <Link href="/homes/compare" className="p-card ak-card">
                <span className="c-journey-ic"><Icon d="M4 5h6v14H4zM14 5h6v14h-6z" /></span>
                <span><b>{COMPARE.open.replace("{n}", String(Math.min(likedCount, total)))}</b><span className="p-sub">{COMPARE.openSub}</span></span>
                <span aria-hidden="true" className="ak-card-go">›</span>
              </Link>
            )}
            <div className="hs-grid">
              {failed !== "search" && homes.map((h, i) => (
                <HomeCard key={h.listing_key} h={h} reaction={picks[h.listing_key]} canReact={p.canReact} onReact={react}
                  hot={hot === h.listing_key || selected === h.listing_key} onHover={setHot} eager={i < 2} />
              ))}
            </div>
            <div ref={sentinel} className="hs-more">{more ? "Loading more homes…" : failed === "more" ? <button type="button" className="p-btn2" onClick={() => setFailed(null)}>More homes didn&rsquo;t load. Try again</button> : failed ? "" : homes.length && homes.length >= total ? "That's every home in this search." : ""}</div>
            <div className="hs-idx-in">{p.idxFooter}</div>
          </>)}
        </section>
      </div>
      <div className="hs-foot-idx">{p.idxFooter}</div>

      <button type="button" className="hs-switch" onClick={() => { setView(view === "map" ? "list" : "map"); setSelected(null); window.scrollTo({ top: 0 }); }}>
        <Icon d={view === "map" ? I.list : I.map} />{view === "map" ? `List (${total})` : "Map"}
      </button>

      {sheet && sheet !== "ask" && (
        <FilterSheet kind={sheet} c={c} total={total} loading={loading} showSold={p.showSold} saved={saved}
          onChange={update} onClose={() => setSheet(null)}
          onOpenSaved={(s) => { setText(criteriaFrom(Object.fromEntries(new URLSearchParams(s.query))).area ?? ""); setC(criteriaFrom(Object.fromEntries(new URLSearchParams(s.query)))); setSaved((cur) => cur.map((x) => (x.id === s.id ? { ...x, isNew: 0 } : x))); markSearchSeen(s.id).catch(() => null); setSheet(null); }}
          onDeleteSaved={(s) => { setSaved((cur) => cur.filter((x) => x.id !== s.id)); deleteSearch(s.id).catch(() => null); }}
          onReset={() => setC((cur) => ({ area: cur.area, bounds: cur.bounds, sort: cur.sort, ...(sheet === "price" ? { beds: cur.beds, baths: cur.baths, types: cur.types, minSqft: cur.minSqft, minLot: cur.minLot, minYear: cur.minYear, days: cur.days, open: cur.open, cut: cur.cut, features: cur.features, status: cur.status } : sheet === "rooms" ? { minPrice: cur.minPrice, maxPrice: cur.maxPrice, types: cur.types, minSqft: cur.minSqft, minLot: cur.minLot, minYear: cur.minYear, days: cur.days, open: cur.open, cut: cur.cut, features: cur.features, status: cur.status } : sheet === "type" ? { minPrice: cur.minPrice, maxPrice: cur.maxPrice, beds: cur.beds, baths: cur.baths, minSqft: cur.minSqft, minLot: cur.minLot, minYear: cur.minYear, days: cur.days, open: cur.open, cut: cur.cut, features: cur.features, status: cur.status } : { minPrice: cur.minPrice, maxPrice: cur.maxPrice, beds: cur.beds, baths: cur.baths, types: cur.types }) }))} />
      )}
      {sheet === "ask" && <AskSheet listingKey={null} address={null} onClose={() => setSheet(null)} onSent={() => say("Sent. Zack will get back to you soon.")} />}
      {toast && <div className="hs-toast" role="status">{toast}</div>}
      {p.assistant && <AssistantPanel info={p.assistant} open={asking} onClose={closeAsk} query={qs} total={total} onSearch={applySearch} />}
      {p.tabs}
    </div>
  );
}

function Welcome({ name, onClose, onAsk }: { name: string | null; onClose: () => void; onAsk: () => void }) {
  return (
    <section className="hs-welcome">
      <button type="button" className="hs-wx" aria-label="Close welcome" onClick={onClose}>×</button>
      <h2>Welcome{name ? `, ${name}` : ""}! Your account is ready.</h2>
      <p>Search every home for sale around Huntsville and Madison. Tap ♥ to save the ones you like. Your searches and favorites stay on your account on any device.</p>
      <p>Whenever you&rsquo;re ready, Zack can help you buy or sell. He&rsquo;ll see your favorites, so you never have to start from scratch.</p>
      <div className="hs-wbtns">
        <button type="button" className="hs-wb" onClick={onAsk}>Tell Zack what you&rsquo;re looking for</button>
        <a className="ghost" href="sms:+12567835077">Text Zack</a>
      </div>
    </section>
  );
}

function ComingSoon() {
  return (
    <section className="p-card hs-empty">
      <h2>Home search is almost here</h2>
      <p>Zack is connecting every home for sale in North Alabama. Once it&rsquo;s live you&rsquo;ll see them here on a map, with photos, and you can save your favorites.</p>
      <p>Looking now? Text Zack and he&rsquo;ll send homes that fit today.</p>
      <a className="p-btn" href="sms:+12567835077">Text Zack</a>
    </section>
  );
}

function NoMatch({ c, onClear, onWiden }: { c: Criteria; onClear: () => void; onWiden: () => void }) {
  if (c.picks === "like") return <section className="p-card hs-empty"><h2>No saved homes yet</h2><p>Tap ♥ on any home and it lands here. Zack sees your favorites too.</p></section>;
  if (c.picks === "pass") return <section className="p-card hs-empty"><h2>No hidden homes</h2></section>;
  return (
    <section className="p-card hs-empty">
      <h2>No homes match yet</h2>
      <p>{c.bounds || c.area ? "Try a wider area, or loosen a filter." : "Try loosening a filter. New listings show up here as soon as they hit the market."}</p>
      <div className="p-actions">{(c.bounds || c.area) && <button type="button" className="p-btn2" onClick={onWiden}>Search everywhere</button>}<button type="button" className="p-btn" onClick={onClear}>Clear filters</button></div>
    </section>
  );
}

function FilterSheet({ kind, c, total, loading, showSold, saved, onChange, onClose, onReset, onOpenSaved, onDeleteSaved }: {
  kind: Exclude<Sheet, null | "ask">; c: Criteria; total: number; loading: boolean; showSold: boolean; saved: SavedSearch[];
  onChange: (p: Partial<Criteria>) => void; onClose: () => void; onReset: () => void;
  onOpenSaved: (s: SavedSearch) => void; onDeleteSaved: (s: SavedSearch) => void;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [onClose]);
  const title = { price: "Price", rooms: "Beds & baths", type: "Home type", more: "More filters", saved: "Saved searches" }[kind];
  const seg = (vals: number[], cur: number | undefined, set: (v: number | undefined) => void, label: string) => (
    <div className="hs-seg" role="group" aria-label={label}>
      <button type="button" className={`hs-seg-b${!cur ? " on" : ""}`} aria-pressed={!cur} onClick={() => set(undefined)}>Any</button>
      {vals.map((v) => <button key={v} type="button" className={`hs-seg-b${cur === v ? " on" : ""}`} aria-pressed={cur === v} onClick={() => set(v)}>{v}+</button>)}
    </div>
  );
  return (
    <>
      <div className="hs-scrim" onClick={onClose} />
      <div className="hs-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="hs-sheet-head"><h2>{title}</h2><button type="button" className="hs-close" aria-label="Close" onClick={onClose}>×</button></div>
        <div className="hs-sheet-body">
          {kind === "price" && (
            <div className="hs-group">
              <div className="hs-two">
                <select aria-label="Lowest price" value={c.minPrice ?? ""} onChange={(e) => onChange({ minPrice: e.target.value ? Number(e.target.value) : undefined })}>
                  <option value="">No min</option>{PRICES.map((v) => <option key={v} value={v}>{tag(v)}</option>)}
                </select>
                <span>to</span>
                <select aria-label="Highest price" value={c.maxPrice ?? ""} onChange={(e) => onChange({ maxPrice: e.target.value ? Number(e.target.value) : undefined })}>
                  <option value="">No max</option>{PRICES.map((v) => <option key={v} value={v}>{tag(v)}</option>)}
                </select>
              </div>
              <div className="hs-quick">
                {[[undefined, 300000, "Under $300K"], [300000, 450000, "$300K–450K"], [450000, 600000, "$450K–600K"], [600000, undefined, "$600K+"]].map(([a, b, l]) => (
                  <button key={l as string} type="button" onClick={() => onChange({ minPrice: a as number | undefined, maxPrice: b as number | undefined })}>{l}</button>
                ))}
              </div>
            </div>
          )}
          {kind === "rooms" && (<>
            <div className="hs-group"><h3>Bedrooms</h3>{seg([1, 2, 3, 4, 5], c.beds, (v) => onChange({ beds: v }), "Bedrooms")}</div>
            <div className="hs-group"><h3>Bathrooms</h3>{seg([1, 2, 3, 4], c.baths, (v) => onChange({ baths: v }), "Bathrooms")}</div>
          </>)}
          {kind === "type" && (
            <div className="hs-types">
              {HOME_TYPES.map((t) => {
                const on = !!c.types?.includes(t.key);
                return (
                  <label key={t.key} className={on ? "on" : ""}>
                    <input type="checkbox" checked={on} onChange={() => {
                      const next = on ? (c.types ?? []).filter((x) => x !== t.key) : [...(c.types ?? []), t.key];
                      onChange({ types: next.length ? next : undefined });
                    }} />{t.label}
                  </label>
                );
              })}
            </div>
          )}
          {kind === "more" && (<>
            <div className="hs-group"><h3>Show</h3>
              <select aria-label="Listing status" value={c.status ?? ""} onChange={(e) => onChange({ status: e.target.value || undefined })}>
                <option value="">For sale and coming soon</option>
                <option value="Active">For sale only</option>
                <option value="Coming Soon">Coming soon only</option>
                <option value="Pending">Pending and under contract</option>
                {showSold && <option value="Closed">Recently sold</option>}
              </select>
            </div>
            <div className="hs-group"><h3>Listed in the last</h3>
              {(() => { const vals = [1, 7, 14, 30]; return (
                <div className="hs-seg" role="group" aria-label="Listed in the last">
                  <button type="button" className={`hs-seg-b${!c.days ? " on" : ""}`} onClick={() => onChange({ days: undefined })}>Any time</button>
                  {vals.map((v) => <button key={v} type="button" className={`hs-seg-b${c.days === v ? " on" : ""}`} onClick={() => onChange({ days: v })}>{v === 1 ? "Day" : `${v} days`}</button>)}
                </div>); })()}
            </div>
            <div className="hs-group hs-two" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <label>Square feet<select value={c.minSqft ?? ""} onChange={(e) => onChange({ minSqft: e.target.value ? Number(e.target.value) : undefined })}>
                <option value="">Any size</option>{[1000, 1500, 2000, 2500, 3000, 3500, 4000].map((v) => <option key={v} value={v}>{v.toLocaleString()}+</option>)}
              </select></label>
              <label>Lot size<select value={c.minLot ?? ""} onChange={(e) => onChange({ minLot: e.target.value ? Number(e.target.value) : undefined })}>
                <option value="">Any lot</option>{[0.25, 0.5, 1, 2, 5, 10].map((v) => <option key={v} value={v}>{v}+ acres</option>)}
              </select></label>
              <label>Year built<select value={c.minYear ?? ""} onChange={(e) => onChange({ minYear: e.target.value ? Number(e.target.value) : undefined })}>
                <option value="">Any year</option>{[1960, 1980, 1990, 2000, 2010, 2015, 2020].map((v) => <option key={v} value={v}>{v} or newer</option>)}
              </select></label>
            </div>
            <label className={`hs-toggle${c.open ? " on" : ""}`}><input type="checkbox" checked={!!c.open} onChange={(e) => onChange({ open: e.target.checked || undefined })} />Open houses only</label>
            <label className={`hs-toggle${c.cut ? " on" : ""}`}><input type="checkbox" checked={!!c.cut} onChange={(e) => onChange({ cut: e.target.checked || undefined })} />Price cuts only</label>
            <div className="hs-group"><h3>Features</h3>
              <div className="hs-quick hs-feats" role="group" aria-label="Features">{FEATURES.map((f) => {
                const on = !!c.features?.includes(f.key);
                return <button key={f.key} type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => { const next = on ? c.features!.filter((k) => k !== f.key) : [...(c.features ?? []), f.key]; onChange({ features: next.length ? next : undefined }); }}>{f.label}</button>;
              })}</div>
              <p className="p-sub">Finds homes whose description mentions it.</p>
            </div>
          </>)}
          {kind === "saved" && (saved.length ? saved.map((s) => (
            <div key={s.id} className="hs-saved">
              <button type="button" className="hs-saved-open" onClick={() => onOpenSaved(s)}>{s.name}</button>
              {s.isNew > 0 && <span className="hs-new">{s.isNew} new</span>}
              <button type="button" className="hs-del" aria-label={`Delete saved search ${s.name}`} onClick={() => onDeleteSaved(s)}>Delete</button>
            </div>
          )) : <p className="p-sub">Pick a few filters, then tap Save search. Your searches stay on your account, and new homes that match show up with a count here.</p>)}
        </div>
        {kind !== "saved" && (
          <div className="hs-sheet-foot">
            <button type="button" className="hs-ghost" onClick={onReset}>Reset</button>
            <button type="button" onClick={onClose}>{loading ? "Searching…" : `Show ${total.toLocaleString()} ${total === 1 ? "home" : "homes"}`}</button>
          </div>
        )}
      </div>
    </>
  );
}
