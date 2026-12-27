"use client";
import { useEffect, useMemo, useState } from "react";
import { cleanReport, dollars, MAX_NOTE, MAX_SOLD, threeFrom, type PriceReport } from "@/lib/price-report";
import { showCentral } from "@/lib/time";
import { sendPriceReport } from "./price-report-actions";

type S = { place: string; details: string; price: string; on: string };
type O = { price: string; costs: string };
type Draft = { low: string; high: string; note: string; sold: S[]; options: O[] };
export type RecentSale = { id: string; street: string | null; beds: number | null; baths: number | null; sqft: number | null; sold_price: number | null; sold_on: string | null };

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const box = (n: number | null | undefined) => (n == null ? "" : n.toLocaleString("en-US"));
const noSale: S = { place: "", details: "", price: "", on: "" };
const three = (xs: O[]) => [0, 1, 2].map((i) => xs[i] ?? { price: "", costs: "" });
const fits = (x: unknown): x is Draft => { const d = x as Draft; return !!d && [d.low, d.high, d.note].every((v) => typeof v === "string") && Array.isArray(d.sold) && Array.isArray(d.options); };

// The agent's side of the price report: where it stands, the range, the sales behind it and up to
// three prices the seller can pick. Unsent numbers stay in this browser.
export function PriceReportPanel({ dealId, report: r, price, sales, open }: { dealId: string; report: PriceReport; price: number | null; sales: RecentSale[]; open: boolean }) {
  const key = `price-report-${dealId}`;
  const base = useMemo<Draft>(() => ({
    low: box(r.report?.low), high: box(r.report?.high), note: r.report?.note ?? "",
    sold: (r.report?.sold ?? []).map((s) => ({ ...s, price: box(s.price) })),
    options: three((r.report?.options ?? []).map((o) => ({ price: box(o.price), costs: box(o.costs) }))),
  }), [r]);
  const [d, setD] = useState<Draft>(base);
  const [kept, setKept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key), x: unknown = raw ? JSON.parse(raw) : null;
      if (fits(x)) { setD({ ...x, options: three(x.options) }); setKept(true); }
    } catch {}
  }, [key]);
  const change = (next: Partial<Draft>) => { const all = { ...d, ...next }; setD(all); setKept(true); setMsg(""); try { localStorage.setItem(key, JSON.stringify(all)); } catch {} };
  const forget = () => { setKept(false); try { localStorage.removeItem(key); } catch {} };
  const sold = (i: number, k: keyof S, v: string) => change({ sold: d.sold.map((s, j) => (j === i ? { ...s, [k]: v } : s)) });
  const option = (i: number, k: keyof O, v: string) => change({ options: d.options.map((o, j) => (j === i ? { ...o, [k]: v } : o)) });

  // What stands between this and sending it, in words. Nothing is dropped without saying so.
  const low = dollars(d.low), high = dollars(d.high), prices = d.options.map((o) => dollars(o.price));
  const fix = [
    (!low || !high) && "Add the low and high end of the range.",
    !!low && !!high && high < low && "The high end is under the low end.",
    !prices.some(Boolean) && "Add at least one price they can pick.",
    d.options.some((o, i) => o.price.trim() && !prices[i]) && "One of the prices isn't a number. Type it in full, like 399,000.",
    new Set(prices.filter(Boolean)).size < prices.filter(Boolean).length && "Two of the prices are the same.",
    d.options.some((o, i) => o.costs.trim() && !(dollars(o.costs) && prices[i] && dollars(o.costs)! < prices[i]!)) && "Each cost needs a price beside it, and has to be a smaller number.",
    d.sold.some((s) => (s.place.trim() || s.details.trim() || s.price.trim() || s.on) && !(s.place.trim() && dollars(s.price))) && "Each sale needs a place and a sold price, or remove it.",
    // Some computers show a plain box here in place of a month picker.
    d.sold.some((s) => s.on.trim() && !/^20\d\d-(0[1-9]|1[0-2])$/.test(s.on.trim())) && "Type the month sold like 2026-11.",
  ].filter((x): x is string => !!x);
  const spread = threeFrom(low, high);
  const left = sales.filter((s) => s.street && s.sold_price && !d.sold.some((x) => x.place === s.street && dollars(x.price) === Math.round(Number(s.sold_price))));
  const addSale = (s?: RecentSale) => {
    const row: S = s ? { place: s.street ?? "", details: [s.beds && `${s.beds} bd`, s.baths && `${s.baths} ba`, s.sqft && `${Number(s.sqft).toLocaleString("en-US")} sq ft`].filter(Boolean).join(" · "), price: box(Math.round(Number(s.sold_price))), on: (s.sold_on ?? "").slice(0, 7) } : noSale;
    change({ sold: [...d.sold, row] });
  };

  async function run(action: "report" | "clear" | "use") {
    if (action === "clear") change(d);      // keeps the numbers in this browser, to fix and send again
    setBusy(true); setMsg("");
    const out = await sendPriceReport(dealId, action, action === "report" ? cleanReport(d) : undefined).catch(() => ({ error: "That didn't go through. Try again." }));
    setBusy(false);
    if ("error" in out) return setMsg(out.error);
    if (action === "report") forget();
    setMsg(action === "report" ? "On their page now, for them to pick a price." : action === "clear" ? "Taken off their page. Your numbers are still here." : "Set as the price on this deal.");
  }

  const isSet = !!r.pick && r.pick.price === price;
  const states: { on: boolean; text: string }[] = [
    { on: !!r.report, text: r.report ? `You sent a report ${showCentral(r.report.at)}: ${money(r.report.low)} to ${money(r.report.high)}` : "No report sent yet" },
    { on: !!r.pick, text: r.pick ? `They picked ${money(r.pick.price)}, ${showCentral(r.pick.at)}` : "They pick a price" },
    { on: isSet, text: isSet ? `${money(price!)} is the price on this deal` : r.pick ? `The price on this deal is ${price == null ? "blank" : money(price)}` : "You set it on this deal" },
  ];

  return (
    <div className="lcp">
      <h3>Price report <span className="muted">· nothing is texted, it shows on their page</span></h3>
      <ul className="lcp-state">{states.map((s, i) => <li key={i}><span className={`lcp-dot${s.on ? " on" : ""}`} aria-hidden="true" /><span>{s.text}</span></li>)}</ul>
      {r.ask && <p className="lcp-look">They asked for an updated report {showCentral(r.ask.at)}.</p>}

      {open && r.report && (
        <div className="inline-actions pr-acts">
          {r.pick && !isSet && <button type="button" disabled={busy} onClick={() => run("use")}>Set the price to {money(r.pick.price)}</button>}
          <a href={`/deal/price?deal=${dealId}`} target="_blank" rel="noopener">See what they see</a>
          <button type="button" className="link" disabled={busy} onClick={() => run("clear")}>Take it back</button>
        </div>
      )}

      {open && (
        <details open={!r.pick || !!r.ask || kept}>
          <summary>{r.report ? "Send an updated report" : "Write their price report"}</summary>
          {r.pick && <p className="muted">An updated report clears their pick, and they choose again.</p>}
          <div className="pr-form">
            <label>Range, low end<input value={d.low} inputMode="numeric" maxLength={14} onChange={(e) => change({ low: e.target.value })} placeholder="389,000" /></label>
            <label>Range, high end<input value={d.high} inputMode="numeric" maxLength={14} onChange={(e) => change({ high: e.target.value })} placeholder="409,000" /></label>
          </div>

          <h4>What sold nearby <span className="muted">· up to {MAX_SOLD}, and only what you&rsquo;d show them</span></h4>
          {d.sold.map((s, i) => (
            <div key={i} className="pr-form is-sale">
              <label>Which home<input value={s.place} maxLength={80} onChange={(e) => sold(i, "place", e.target.value)} placeholder="12 Main St, or 0.4 miles away" /></label>
              <label>Details<input value={s.details} maxLength={80} onChange={(e) => sold(i, "details", e.target.value)} placeholder="4 bd · 2.5 ba · 2,380 sq ft" /></label>
              <label>Sold for<input value={s.price} inputMode="numeric" maxLength={14} onChange={(e) => sold(i, "price", e.target.value)} placeholder="396,500" /></label>
              <label>Month sold<input type="month" placeholder="2026-11" value={s.on} onChange={(e) => sold(i, "on", e.target.value)} /></label>
              <button type="button" className="link" onClick={() => change({ sold: d.sold.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          ))}
          {d.sold.length < MAX_SOLD && (
            <div className="inline-actions pr-acts">
              <button type="button" className="link" onClick={() => addSale()}>Add a sale</button>
              {left.length > 0 && (
                <select value="" aria-label="Add one of your recent sales" onChange={(e) => { const s = left.find((x) => x.id === e.target.value); if (s) addSale(s); }}>
                  <option value="">Add one of your recent sales</option>
                  {left.map((s) => <option key={s.id} value={s.id}>{s.street}, {money(Number(s.sold_price))}</option>)}
                </select>
              )}
            </div>
          )}

          <h4>Prices they can pick <span className="muted">· one to three</span></h4>
          {spread.length > 0 && !d.options.some((o) => o.price.trim()) && <button type="button" className="link" onClick={() => change({ options: three(spread.map((n, i) => ({ price: box(n), costs: d.options[i]?.costs ?? "" }))) })}>Use {spread.map(money).join(", ")}</button>}
          {d.options.map((o, i) => {
            const p = dollars(o.price), c = dollars(o.costs);
            return (
              <div key={i} className="pr-form is-price">
                <label>Price {i + 1}<input value={o.price} inputMode="numeric" maxLength={14} onChange={(e) => option(i, "price", e.target.value)} placeholder={["389,000", "399,000", "409,000"][i]} /></label>
                <label>Total costs to sell, in dollars (optional)<input value={o.costs} inputMode="numeric" maxLength={14} onChange={(e) => option(i, "costs", e.target.value)} placeholder="Fees, closing company, taxes" /></label>
                <span className="muted">{p && c && c < p ? `Net ${money(p - c)}` : p ? "No net shown" : ""}</span>
              </div>
            );
          })}
          <p className="muted">They see one total for costs, never a fee or a percentage.</p>

          <label>Note for them (optional)<textarea value={d.note} rows={3} maxLength={MAX_NOTE} onChange={(e) => change({ note: e.target.value })} placeholder="Why this range, in your words" /></label>
          {kept && fix.length > 0 && <ul className="muted pr-fix">{fix.map((f) => <li key={f}>{f}</li>)}</ul>}
          <div className="inline-actions pr-acts">
            <button type="button" disabled={busy || fix.length > 0} onClick={() => run("report")}>{busy ? "Sending…" : r.report ? "Send the updated report" : "Send it to their page"}</button>
            {kept && <span className="muted">Kept in this browser until you send it</span>}
          </div>
        </details>
      )}
      <p role="status" className="muted">{msg}</p>
    </div>
  );
}
