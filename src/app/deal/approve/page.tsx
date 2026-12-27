import Link from "next/link";
import { COPY, factLine, listingApproved, listingReady } from "@/lib/listing-copy";
import { say } from "@/lib/snap-wording";
import { ListingPhoto } from "@/components/idx";
import { HomeArt, Icon, ICON, LandArt, splitAddress } from "../card-bits";
import { openCopyPage } from "../listing-copy-data";
import { priceReport } from "../price-report-data";
import { priceIsSet } from "@/lib/price-report";
import { CopyShell } from "../copy-head";
import { PLAN_MATCH } from "../stage-cards";
import { ApproveButton } from "./approve-button";

export const metadata = { title: "Approve your listing" };
const fmt = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" });

// The last look before a home goes on the MLS (prototype "golive"): what's done, the listing the way
// a buyer will read it, and one button. The button only works once the agent has asked for it.
export default async function Approve({ searchParams }: { searchParams: Promise<{ deal?: string; as?: string; theme?: string }> }) {
  const sp = await searchParams;
  const p = await openCopyPage(sp);
  const [{ data: steps }, report] = await Promise.all([p.sb.from("deal_steps").select("label,done").eq("deal_id", p.deal.id), priceReport(p.sb, p.deal.id)]);
  const ticked = (re: RegExp) => (steps ?? []).some((s) => s.done && re.test(s.label));
  const S = (l: string, more?: Record<string, string>) => say(l, p.w, more);
  const price = p.deal.price == null ? null : Number(p.deal.price);
  const ok = listingApproved(p.copy, price), ready = listingReady(p.copy, price);
  const [street, town] = splitAddress(p.deal.address);
  const land = !!p.deal.is_land;
  const rows: { label: string; done: boolean; href?: string; word?: string }[] = [
    { label: "Property questionnaire", done: p.formSent || ticked(PLAN_MATCH.told), href: p.link("/deal/questionnaire") },
    { label: "List price", done: price != null && (ready || ok || ticked(PLAN_MATCH.price) || priceIsSet(report, price)), href: report?.report ? p.link("/deal/price") : undefined, word: price != null ? fmt(price) : undefined },
    { label: "Photos", done: !!p.deal.photo_url || ticked(PLAN_MATCH.photos) },
    { label: "Listing description", done: !!p.copy.approved, href: p.link("/deal/description"), word: p.copy.approved ? "Approved" : p.copy.agent ? "Ready for you" : undefined },
  ];
  const text = p.copy.approved?.text;
  const facts = factLine(p.answers);

  return (
    <CopyShell p={p} theme={sp.theme} title={COPY.goTitle} sub={S(COPY.goSub)}>
      <main className="p-main q-main">
        {ok && (
          <section className="p-card ld-ok" role="status">
            <span className="q-done-ic"><Icon d={ICON.check} size={24} /></span>
            <div><h2>{COPY.goneTitle}</h2><p className="p-sub">{S(COPY.goneBody, { date: day(p.copy.listing!.at), price: fmt(p.copy.listing!.price) })}</p></div>
          </section>
        )}
        {!ok && p.copy.listing && price != null && <p className="p-note q-lead"><Icon d={ICON.clock} size={16} /><span>{S(COPY.priceMoved, { old: fmt(p.copy.listing.price), price: fmt(price) })}</span></p>}

        <section className="p-card ld-check" aria-labelledby="ld-check-h">
          <h2 id="ld-check-h">{COPY.checklist}</h2>
          <ul>
            {rows.map((r) => {
              const inner = (<>
                <span className={`lp-dot${r.done ? " is-on" : ""}`}>{r.done && <Icon d={ICON.check} size={12} />}</span>
                <span className="ld-check-l">{r.label}</span>
                <span className={r.done ? "ld-yes" : "ld-todo"}>{r.word ?? (r.done ? "Done" : "To do")}</span>
              </>);
              return <li key={r.label}>{r.href ? <Link href={r.href}>{inner}<Icon d={ICON.chevron} size={16} /></Link> : <div>{inner}</div>}</li>;
            })}
          </ul>
        </section>

        <section className="p-card ld-preview" aria-label={COPY.preview}>
          <div className="ld-photo">{p.deal.photo_url ? <ListingPhoto url={p.deal.photo_url} alt={street} className="ld-img" /> : land ? <LandArt /> : <HomeArt />}</div>
          <div className="ld-preview-b">
            <span className="p-sub">{COPY.preview}</span>
            <b className="ld-price">{price != null ? fmt(price) : COPY.noPrice}</b>
            <span className="ld-addr">{[[street, town.replace(/,?\s*AL\b.*$/i, "")].filter(Boolean).join(", "), facts].filter(Boolean).join(" · ")}</span>
            <p className={text ? "ld-read" : "p-sub"}>{text ?? COPY.noText}</p>
          </div>
        </section>
        {!ok && <p className="p-note"><Icon d={ICON.shield} size={16} /><span>{S(ready ? COPY.goNote : COPY.wait)}</span></p>}
      </main>
      {ok ? <div className="q-foot"><div className="p-actions"><Link className="p-btn" href={p.back}>{COPY.back}</Link></div></div>
        : ready && price != null && <ApproveButton deal={p.deal.id} seen={p.copy.agent?.at ?? null} price={price} priceText={fmt(price)} street={street} who={p.w} readOnly={p.agent} />}
    </CopyShell>
  );
}
