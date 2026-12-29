import { requireAgent } from "@/lib/supabase-server";
import { everyRow } from "@/lib/every-row";
import { showCentral, toCentralInput } from "@/lib/time";
import { DealDocuments, type DealDoc } from "./deal-documents";
import { FormAnswers, type FormRow } from "./form-answers";
import { InviteButton } from "./invite-button";
import { ListingCopyPanel } from "./listing-copy-panel";
import { PriceReportPanel, type RecentSale } from "./price-report-panel";
import { readPriceReport } from "@/lib/price-report";
import { cleanAnswers } from "@/lib/forms";
import { readCopy, starterFrom } from "@/lib/listing-copy";
import { SignupLink } from "./signup-link";
import { addClients, linkDeals, saveSharedDates, unlinkDeals } from "./side-actions";
import { ReachPanel } from "../reach/reach-panel";
import type { ReachRow } from "@/lib/reach";
import { SHOWING_COLS, ShowingsPanel, type ShowingRow } from "../showings/showings-panel";
import { addDealVendor, hideDealVendor, removeDealVendor, unhideDealVendor } from "../vendors/actions";
import { stageNames } from "@/lib/stages";
import { earlierUpdates, postedOn, UPDATES, type Update } from "@/lib/updates";
import {
  addClient, addOffer, addStep, addTourHome, removeTourHome, deleteOffer, deleteStep, removeClient, removeUpdate, saveDeal, setOfferStatus, toggleStep,
} from "./actions";

type Step = { id: string; label: string; due_at: string | null; done: boolean; sort: number };
type Offer = { id: string; label: string | null; price: number | null; financing: string | null; concessions: number | null; est_costs: number | null; net_to_seller: number | null; status: string };
type Deal = {
  id: string; kind: string; address: string | null; price: number | null; stage: number; stage_names: string[];
  next_deadline_label: string | null; next_deadline_at: string | null; latest_update: string | null;
  latest_update_at: string | null; closing_on: string | null; status: string; market_area: string | null;
  property_id: string | null; source_buyer_home_id: string | null;
  mls_number: string | null; listing_key: string | null; photo_url: string | null;
  deal_homes: { id: string; address: string | null; mls_number: string | null; listing_key: string | null; tour_at: string | null; note: string | null; sort: number }[];
  deal_clients: { contact_id: string; contacts: { name: string; household: string | null; phone: string | null } | null }[];
  deal_steps: Step[]; offers: Offer[]; deal_documents: DealDoc[];
  listing_copy?: unknown; price_report?: unknown; show_showings?: boolean; show_reach?: boolean; listing_stats?: ReachRow[]; deal_vendors?: { vendor_id: string }[]; deal_vendor_hides?: { vendor_id: string }[];
};

const x0 = (m: { name: string }[]) => m[0]?.name ?? "";
// A deal is under contract once it reaches the "Under contract" step (step 3 in both the selling and buying step lists).
const contractStep = (names: string[]) => (names.indexOf("Under contract") + 1) || 3;
const isUnderContract = (d: { stage: number; stage_names: string[] }) => d.stage >= contractStep(d.stage_names);
type View = "all" | "listings" | "buyers" | "contract" | "closed";
const VIEWS: { key: View; label: string; empty: string }[] = [
  { key: "all", label: "All active", empty: "No active deals right now." },
  { key: "listings", label: "Listings", empty: "No listings before contract. Add one below as Selling, at Prep or Listed." },
  { key: "buyers", label: "Buyers searching", empty: "No buyers searching. Add one below as Buying, at Prep." },
  { key: "contract", label: "Under contract", empty: "Nothing under contract right now." },
  { key: "closed", label: "Closed", empty: "No closed or cancelled deals yet." },
];
const inView = (v: View, d: { kind: string; stage: number; stage_names: string[]; status: string }) =>
  v === "closed" ? d.status !== "active"
  : d.status !== "active" ? false
  : v === "listings" ? d.kind === "sell" && !isUnderContract(d)
  : v === "buyers" ? d.kind === "buy" && !isUnderContract(d)
  : v === "contract" ? isUnderContract(d)
  : true;

const fmt = (n?: number | null) => (n == null ? "" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));

// Deals: everything a client sees on their deal page. Change a step, deadline or offer here and their page changes.
export default async function Deals({ searchParams }: { searchParams: Promise<{ show?: string; open?: string }> }) {
  const { show: rawShow, open } = await searchParams;
  const show: View = VIEWS.some((v) => v.key === rawShow) ? (rawShow as View) : "all";
  const { sb, agent } = await requireAgent();
  if (!agent) return null; // the layout sends anyone else away
  const [{ data }, people, saleAreas, { data: links }, { data: invites }, { data: activeDeals }, { data: formRows, error: noForms }, { data: showingRows, error: noShowings }, { data: vendorRows }, housed, updateRows] = await Promise.all([
    sb.from("deals")
      .select("*, deal_clients(contact_id, contacts(name, household, phone)), deal_steps(id,label,due_at,done,sort), offers(id,label,price,financing,concessions,est_costs,net_to_seller,status), deal_homes(id,address,mls_number,listing_key,tour_at,note,sort), deal_documents(id,category,label,file_name,size_bytes,visible_to_client,status,uploaded_at,error), listing_stats(stat_date,source,views,saves,shares,origin), deal_vendors(vendor_id), deal_vendor_hides(vendor_id)")
      .in("status", show === "closed" ? ["closed", "cancelled"] : ["active"])
      .order("created_at", { ascending: false }),
    everyRow<{ id: string; name: string }>(() => sb.from("contacts").select("id,name").in("type", ["Buyer", "Seller"]).order("name").order("id")),
    everyRow<RecentSale & { area: string }>(() => sb.from("area_sales").select("id,area,street,beds,baths,sqft,sold_price,sold_on").order("id")),
    sb.from("deal_links").select("sell_deal_id, buy_deal_id"),
    sb.from("client_invites").select("deal_id, contact_id, status, created_at, detail").order("created_at", { ascending: false }).limit(500),
    sb.from("deals").select("id, kind, address, stage, stage_names, status, deal_clients(contacts(name)), deal_steps(label, due_at), closing_on"),
    // Client questionnaires and ShowingTime showings are asked for on their own, so a database without
    // them still opens Deals.
    sb.from("client_forms").select("deal_id,kind,answers,step,submitted_at,updated_at"),
    sb.from("listing_showings").select(SHOWING_COLS).order("starts_at", { ascending: false }).limit(1000),
    sb.from("recommended_vendors").select("id, category, active, contacts(name, company)").order("category"),
    everyRow<{ id: string; name: string; household: string | null }>(() => sb.from("contacts").select("id, name, household").not("household", "is", null).order("id")),
    // Earlier updates (migration 0039), on their own for the same reason. Null where they aren't kept yet.
    sb.from("deal_updates").select("id").limit(1).then(({ error }) => (error ? null
      : everyRow<Update & { deal_id: string }>(() => sb.from("deal_updates").select("id,deal_id,body,posted_at").order("created_at", { ascending: false }).order("id", { ascending: false })))),
  ]);
  const deals = ((data ?? []) as Deal[]).filter((d) => inView(show, d));
  const formOf = (d: Deal) => (formRows ?? []).find((f) => f.deal_id === d.id && f.kind === d.kind) as FormRow | undefined;
  // Offered on the client's page while a sale is in its first step or a buyer has no home picked.
  const formOpen = (d: Deal) => d.status === "active" && (d.kind === "sell" ? d.stage === 1 && !d.listing_key : d.stage < 3 && !/\d/.test(d.address ?? ""));
  const vendorList = (vendorRows ?? []) as unknown as { id: string; category: string; active: boolean; contacts: { name: string; company: string | null } | null }[];
  const vendorName = (id: string) => { const v = vendorList.find((x) => x.id === id); return v ? `${v.contacts?.name ?? ""} (${v.category})` : "Vendor"; };
  const allDeals = (activeDeals ?? []) as unknown as { id: string; kind: string; stage: number; stage_names: string[]; status: string }[];
  const counts = Object.fromEntries(VIEWS.map((v) => [v.key, allDeals.filter((d) => inView(v.key, d)).length])) as Record<View, number>;
  type Brief = { id: string; kind: string; address: string | null; closing_on: string | null; deal_clients: { contacts: { name: string } | null }[]; deal_steps: { label: string; due_at: string | null }[] };
  const briefs = new Map(((activeDeals ?? []) as unknown as (Brief & { status: string })[]).filter((d) => d.status === "active").map((d) => [d.id, d]));
  const otherSide = (id: string) => {
    const l = links?.find((x) => x.sell_deal_id === id || x.buy_deal_id === id);
    return l ? { sell: l.sell_deal_id as string, buy: l.buy_deal_id as string, other: (l.sell_deal_id === id ? l.buy_deal_id : l.sell_deal_id) as string } : null;
  };
  const linkedIds = new Set((links ?? []).flatMap((l) => [l.sell_deal_id, l.buy_deal_id]));
  const names = (b?: Brief) => (b?.deal_clients ?? []).map((c) => c.contacts?.name).filter(Boolean).join(", ") || "no clients yet";
  const stepDue = (b: Brief | undefined, re: RegExp) => b?.deal_steps.find((s) => re.test(s.label))?.due_at ?? null;

  // Household mates of each deal's clients who aren't on the deal yet.
  const matesFor = (d: Deal) => {
    const hs = new Set(d.deal_clients.map((c) => c.contacts?.household?.trim().toLowerCase()).filter(Boolean));
    const on = new Set(d.deal_clients.map((c) => c.contact_id));
    return housed.filter((m) => m.household && hs.has(m.household.trim().toLowerCase()) && !on.has(m.id));
  };
  const lastInvites = (d: Deal) => d.deal_clients.flatMap((c) => {
    const i = invites?.find((x) => x.deal_id === d.id && x.contact_id === c.contact_id);
    return i ? [{ name: c.contacts?.name ?? "", status: i.status as string, when: showCentral(i.created_at), detail: i.detail as string | null }] : [];
  });
  const areas = [...new Set(saleAreas.map((r) => r.area))].sort();

  const ClientPicker = ({ name = "contact_id" }: { name?: string }) => (
    <select name={name}><option value="">Pick a client</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
  );

  const DealForm = ({ d, kind = "sell" }: { d?: Deal; kind?: string }) => (
    <form action={saveDeal}>
      {d && <input type="hidden" name="id" value={d.id} />}
      <div className="grid2">
        <label>Address<input name="address" defaultValue={d?.address ?? ""} required /></label>
        <label>Buying or selling<select name="kind" defaultValue={d?.kind ?? kind}><option value="sell">Selling</option><option value="buy">Buying</option></select></label>
        <label>Price<input name="price" inputMode="numeric" defaultValue={d?.price ?? ""} /></label>
        <label>Area for recent sales<input name="market_area" defaultValue={d?.market_area ?? ""} placeholder="Madison" list="areas" /></label>
        <label>Where it stands<select name="stage" defaultValue={String(d?.stage ?? 1)}>
          {stageNames(d?.kind ?? kind, d?.stage_names ?? null).map((s, i) => <option key={s} value={i + 1}>{i + 1}. {s}</option>)}
        </select></label>
        <label>Next deadline<input name="next_deadline_label" defaultValue={d?.next_deadline_label ?? ""} placeholder="Appraiser visits" /></label>
        <label>Deadline date and time (Central)<input name="next_deadline_at" type="datetime-local" defaultValue={toCentralInput(d?.next_deadline_at)} /></label>
        <label>Closing date<input name="closing_on" type="date" defaultValue={d?.closing_on ?? ""} /></label>
        <label>MLS number <span className="muted">(photos and details fill in from the feed)</span><input name="mls_number" defaultValue={d?.mls_number ?? ""} placeholder="e.g. 21012345" /></label>
        <label>Photo link <span className="muted">(only until the MLS feed has one)</span><input name="photo_url" type="url" defaultValue={d?.photo_url ?? ""} placeholder="https://…" /></label>
        {d ? (
          <label>Status<select name="status" defaultValue={d.status}><option value="active">Active</option><option value="closed">Closed</option><option value="cancelled">Cancelled</option></select></label>
        ) : (
          <label>Client<ClientPicker /></label>
        )}
      </div>
      <label>Latest update for the client<textarea name="latest_update" rows={2} defaultValue={d?.latest_update ?? ""} /></label>
      {d?.latest_update_at && <p className="muted">Last changed {showCentral(d.latest_update_at)}</p>}
      {d && updateRows && <p className="muted">{UPDATES.how}</p>}
      {!d && <label className="check"><input type="checkbox" name="starter_steps" defaultChecked /> Start with the usual checklist (you can edit it after)</label>}
      <button>{d ? "Save" : "Add deal"}</button>
    </form>
  );

  return (
    <>
      <h1>Deals</h1>
      <datalist id="areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
      <nav className="views" aria-label="Which deals">
        {VIEWS.map((v) => (
          <a key={v.key} href={v.key === "all" ? "/console/deals" : `/console/deals?show=${v.key}`} aria-current={show === v.key ? "page" : undefined}>
            {v.label} <span className="count">{counts[v.key]}</span>
          </a>
        ))}
      </nav>
      <p className="muted">
        {show === "listings" ? "Your listings before a contract (Prep or Listed). Documents and the Dotloop filing work the same here."
          : show === "buyers" ? "Buyers still looking (Prep or Touring). Their documents and homes to see live here until they go under contract."
          : show === "closed" ? "Closed and cancelled deals. Documents stay with each one."
          : "A deal moves to Under contract when you set its step to Under contract, or when a listing or a buyer’s home is marked Under contract."}
        {show !== "closed" && " Clients see nothing until you tap Invite."}
      </p>
      {deals.length === 0 && <p className="muted">{VIEWS.find((v) => v.key === show)?.empty}</p>}
      {deals.map((d) => {
        const steps = [...(d.deal_steps ?? [])].sort((a, b) => a.sort - b.sort);
        const left = steps.filter((s) => !s.done).length;
        return (
          <details key={d.id} className="card deal" open={open === d.id} id={`deal-${d.id}`}>
            <summary>
              <b>{d.address}</b>
              {show === "all" && <span className="tag">{d.kind === "sell" ? (isUnderContract(d) ? "Selling" : "Listing") : isUnderContract(d) ? "Buying" : "Searching"}</span>}
              {d.status === "cancelled" ? <span className="tag tag-warn">Cancelled</span> : d.status === "closed" ? <span className="tag">Closed</span> : null}
              <span className="tag">Step {d.stage} of {d.stage_names.length}: {stageNames(d.kind, d.stage_names)[d.stage - 1]}</span>
              <span className="muted">{d.deal_clients.map((c) => c.contacts?.name).filter(Boolean).join(", ") || "No client yet"}</span>
              {d.next_deadline_label && <span className="muted">{d.next_deadline_label}{d.next_deadline_at ? `, ${showCentral(d.next_deadline_at)}` : ""}</span>}
            </summary>

            {(d.property_id || d.source_buyer_home_id) && <p className="muted">{d.property_id ? <>From your listing. <a href="/console/listings">Listings</a></> : <>From a home on their search. <a href="/console/buyers">Buyers</a></>}</p>}
            <DealForm d={d} />
            {d.status === "active" && <p className="muted">Closed marks the listing Sold (or the buyer&rsquo;s home Bought) and makes these clients Past clients; documents stay. Cancelled puts the listing back to Active, or the buyer back to searching.</p>}

            {(() => {
              const past = earlierUpdates((updateRows ?? []).filter((u) => u.deal_id === d.id), d.latest_update);
              return past.length ? (
                <details className="past-updates">
                  <summary>{UPDATES.panel} ({past.length}) <span className="muted">· {UPDATES.panelSub}</span></summary>
                  <ul className="rows">
                    {past.map((u) => (
                      <li key={u.id}><span>{u.body}</span><span className="muted">{postedOn(u.posted_at)}</span>
                        <form action={removeUpdate}><input type="hidden" name="id" value={u.id} /><button className="link" aria-label={`Remove: ${u.body.slice(0, 60)}`}>Remove</button></form></li>
                    ))}
                  </ul>
                </details>
              ) : null;
            })()}

            <h3>Clients who can see this deal</h3>
            <ul className="rows">
              {d.deal_clients.map((c) => (
                <li key={c.contact_id}>
                  <a href={`/console/contacts?id=${c.contact_id}`}>{c.contacts?.name}</a>
                  {d.status === "active" && <SignupLink contactId={c.contact_id} hasCell={(c.contacts?.phone ?? "").replace(/\D/g, "").length >= 10} />}
                  {d.status !== "cancelled" && <a href={`/deal?as=${c.contact_id}${d.status === "active" ? `&deal=${d.id}` : ""}`} target="_blank" rel="noopener">View as client</a>}
                  <form action={removeClient}><input type="hidden" name="deal_id" value={d.id} /><input type="hidden" name="contact_id" value={c.contact_id} /><button className="link">Remove</button></form>
                </li>
              ))}
              {(() => {
                const m = matesFor(d);
                return m.length ? (
                  <li className="hint">
                    <span>Same household name: {m.map((x) => x.name).join(", ")}. <span className="muted">Anyone you add can see this whole deal.</span></span>
                    <form action={addClients}><input type="hidden" name="deal_id" value={d.id} />{m.map((x) => <input key={x.id} type="hidden" name="contact_id" value={x.id} />)}<button className="link">{m.length > 1 ? "Add them" : `Add ${x0(m)}`}</button></form>
                  </li>
                ) : null;
              })()}
              <li><form action={addClient} className="inline"><input type="hidden" name="deal_id" value={d.id} /><ClientPicker /><button>Add</button></form></li>
            </ul>
            {d.status !== "cancelled" && <InviteButton dealId={d.id} count={d.deal_clients.length} last={lastInvites(d)} />}

            {!noForms && (formOf(d) || formOpen(d)) && <FormAnswers dealId={d.id} kind={d.kind === "buy" ? "buy" : "sell"} row={formOf(d)} />}

            {/* Only once this database has it (migration 0038): while a sale is getting ready, and after as a record of what they picked. */}
            {d.kind === "sell" && d.price_report !== undefined && (() => {
              const report = readPriceReport(d.price_report);
              // The newest sales in this deal's area, to add with one tap.
              const recent = saleAreas.filter((s) => s.area === d.market_area).sort((a, b) => (b.sold_on ?? "").localeCompare(a.sold_on ?? "")).slice(0, 20);
              return (formOpen(d) || !!report.report) && <PriceReportPanel key={`p${report.report?.at ?? "new"}${report.pick?.at ?? ""}`} dealId={d.id} report={report} price={d.price == null ? null : Number(d.price)} sales={formOpen(d) ? recent : []} open={formOpen(d)} />;
            })()}

            {/* Only once this database has it (migration 0035): while a sale is getting ready, and after as a record of what they approved. */}
            {d.kind === "sell" && d.listing_copy !== undefined && (formOpen(d) || !!readCopy(d.listing_copy).agent) && (
              <ListingCopyPanel key={readCopy(d.listing_copy).agent?.at ?? "new"} dealId={d.id} copy={readCopy(d.listing_copy)} price={d.price == null ? null : Number(d.price)} starter={starterFrom(cleanAnswers("sell", formOf(d)?.answers))} open={formOpen(d)} />
            )}

            <h3>Vendors on this deal <span className="muted">· shown first on the client&rsquo;s page as &ldquo;On your deal&rdquo;</span></h3>
            <ul className="rows">
              {(d.deal_vendors ?? []).map((v) => (
                <li key={v.vendor_id}><span>{vendorName(v.vendor_id)}</span>
                  <form action={removeDealVendor}><input type="hidden" name="deal_id" value={d.id} /><input type="hidden" name="vendor_id" value={v.vendor_id} /><button className="link">Remove</button></form></li>
              ))}
              <li>{vendorList.length ? (
                <form action={addDealVendor} className="inline"><input type="hidden" name="deal_id" value={d.id} />
                  <select name="vendor_id" defaultValue=""><option value="" disabled>Pick a recommended vendor</option>{vendorList.filter((v) => v.active && !(d.deal_vendors ?? []).some((x) => x.vendor_id === v.id)).map((v) => <option key={v.id} value={v.id}>{v.contacts?.name} ({v.category})</option>)}</select>
                  <button>Add</button></form>
              ) : <span className="muted">Recommend vendors first on <a href="/console/vendors">Vendors</a>.</span>}</li>
            </ul>
            {vendorList.length > 0 && <>
              <h3>Hidden on this deal <span className="muted">· the client won&rsquo;t see these in &ldquo;People Zack trusts&rdquo;</span></h3>
              <ul className="rows">
                {(d.deal_vendor_hides ?? []).map((v) => (
                  <li key={v.vendor_id}><span>{vendorName(v.vendor_id)}</span>
                    <form action={unhideDealVendor}><input type="hidden" name="deal_id" value={d.id} /><input type="hidden" name="vendor_id" value={v.vendor_id} /><button className="link">Show again</button></form></li>
                ))}
                <li><form action={hideDealVendor} className="inline"><input type="hidden" name="deal_id" value={d.id} />
                  <select name="vendor_id" defaultValue=""><option value="" disabled>Pick a vendor to hide</option>{vendorList.filter((v) => v.active && !(d.deal_vendor_hides ?? []).some((x) => x.vendor_id === v.id)).map((v) => <option key={v.id} value={v.id}>{v.contacts?.name} ({v.category})</option>)}</select>
                  <button>Hide</button></form></li>
              </ul>
            </>}

            {(() => {
              const side = otherSide(d.id);
              if (side) {
                const sell = briefs.get(side.sell), buy = briefs.get(side.buy), other = briefs.get(side.other);
                return (
                  <div className="card side">
                    <h3>Other side of this home <span className="muted">· only you see this</span></h3>
                    <p><a href={`/console/deals?open=${side.other}#deal-${side.other}`}>{other?.address ?? "The other deal"}</a> <span className="muted">({other?.kind === "buy" ? "buyers" : "sellers"}: {names(other)})</span></p>
                    {sell && buy ? (
                      <form action={saveSharedDates}>
                        <input type="hidden" name="sell_id" value={side.sell} /><input type="hidden" name="buy_id" value={side.buy} />
                        <p className="muted">Set these once and both sides&rsquo; pages change. Offers, notes, updates and documents stay separate.</p>
                        <div className="grid2">
                          <label>Inspection deadline<input name="inspection" type="datetime-local" defaultValue={toCentralInput(stepDue(sell, /^inspection/i) ?? stepDue(buy, /^inspection/i))} /></label>
                          <label>Appraisal<input name="appraisal" type="datetime-local" defaultValue={toCentralInput(stepDue(sell, /^appraisal/i) ?? stepDue(buy, /^appraisal/i))} /></label>
                          <label>Final walk-through<input name="walkthrough" type="datetime-local" defaultValue={toCentralInput(stepDue(sell, /^final walk/i) ?? stepDue(buy, /^final walk/i))} /></label>
                          <label>Closing date<input name="closing_on" type="date" defaultValue={sell.closing_on ?? buy.closing_on ?? ""} /></label>
                          <label>Closing time (optional)<input name="closing" type="datetime-local" defaultValue={toCentralInput(stepDue(sell, /^closing/i) ?? stepDue(buy, /^closing/i))} /></label>
                        </div>
                        <div className="inline-actions"><button>Save for both sides</button></div>
                      </form>
                    ) : <p className="muted">Shared dates work while both deals are under contract.</p>}
                    <form action={unlinkDeals}><input type="hidden" name="sell_id" value={side.sell} /><button className="link">Unlink</button></form>
                  </div>
                );
              }
              if (d.status !== "active") return null;
              const options = [...briefs.values()].filter((b) => b.kind !== d.kind && !linkedIds.has(b.id));
              return options.length ? (
                <form action={linkDeals} className="inline side-link">
                  <input type="hidden" name="deal_id" value={d.id} />
                  <span className="muted">Representing the {d.kind === "sell" ? "buyers" : "sellers"} too?</span>
                  <select name="other_id" defaultValue=""><option value="" disabled>Pick their deal</option>{options.map((o) => <option key={o.id} value={o.id}>{o.address} ({names(o)})</option>)}</select>
                  <button className="link">Link the two sides</button>
                </form>
              ) : null;
            })()}

            {d.mls_number && <p className="muted">{d.listing_key ? <>Linked to the MLS listing. <a href={`/homes/${encodeURIComponent(d.listing_key)}`}>See what the client sees</a></> : `MLS ${d.mls_number}: links on its own once the feed brings that listing in.`}</p>}

            <h3>Text a client about this deal</h3>
            <p className="muted">{d.deal_clients.map((c, i) => <span key={c.contact_id}>{i ? " · " : ""}<a href={`/console/contacts?id=${c.contact_id}`}>Text {c.contacts?.name}</a></span>)}{!d.deal_clients.length && "Add a client first."} Templates there fill in this deal&rsquo;s address, update and next step.</p>

            {d.kind === "buy" && (<>
              <h3>Homes to see <span className="muted">· shown on the client&rsquo;s page</span></h3>
              <ul className="rows">
                {[...(d.deal_homes ?? [])].sort((a, b) => a.sort - b.sort).map((h) => (
                  <li key={h.id}>
                    <span>{h.address || `MLS ${h.mls_number}`} {h.mls_number && <span className="muted">MLS {h.mls_number}{h.listing_key ? " · linked" : " · waiting on feed"}</span>}</span>
                    <span className="muted">{h.tour_at ? showCentral(h.tour_at) : ""}{h.note ? ` · ${h.note}` : ""}</span>
                    <form action={removeTourHome}><input type="hidden" name="id" value={h.id} /><button className="link">Remove</button></form>
                  </li>
                ))}
                <li>
                  <form action={addTourHome} className="inline wrap-row">
                    <input type="hidden" name="deal_id" value={d.id} />
                    <input name="mls_number" placeholder="MLS number" />
                    <input name="address" placeholder="or address" />
                    <input name="tour_at" type="datetime-local" aria-label="Tour time (Central)" />
                    <input name="note" placeholder="Note for the client" />
                    <button>Add home</button>
                  </form>
                </li>
              </ul>
            </>)}

            <h3>Checklist <span className="muted">· {left} of {steps.length} left</span></h3>
            <ul className="rows">
              {steps.map((s) => (
                <li key={s.id}>
                  <form action={toggleStep}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="done" value={String(s.done)} />
                    <button className="tick" aria-label={s.done ? "Mark not done" : "Mark done"}>{s.done ? "✓" : "○"}</button></form>
                  <span className={s.done ? "muted" : ""}>{s.label}</span>
                  <span className="muted">{showCentral(s.due_at)}</span>
                  <form action={deleteStep}><input type="hidden" name="id" value={s.id} /><button className="link">Delete</button></form>
                </li>
              ))}
              <li>
                <form action={addStep} className="inline">
                  <input type="hidden" name="deal_id" value={d.id} />
                  <input name="label" placeholder="New step, like Termite letter" required />
                  <input name="due_at" type="datetime-local" aria-label="Due (Central)" />
                  <button>Add step</button>
                </form>
              </li>
            </ul>

            {d.kind === "sell" && !noShowings && <ShowingsPanel rows={((showingRows ?? []) as unknown as ShowingRow[]).filter((s) => s.deal_id === d.id)} dealId={d.id} shown={d.show_showings !== false} />}

            {d.kind === "sell" && <ReachPanel rows={d.listing_stats ?? []} address={d.address ?? ""} dealId={d.id} shown={d.show_reach !== false} />}

            <DealDocuments dealId={d.id} docs={d.deal_documents ?? []} address={d.address ?? "this deal"} clients={d.deal_clients.map((c) => c.contacts?.name).filter((n): n is string => !!n)} />

            {d.kind === "buy" && (<>
              <h3>Their offers <span className="muted">· shown on the client&rsquo;s page</span></h3>
              <ul className="rows">
                {d.offers.map((o) => (
                  <li key={o.id}>
                    <span><b>{fmt(o.price)}</b> {o.label} <span className="muted">{o.financing}</span></span>
                    <form action={setOfferStatus} className="inline">
                      <input type="hidden" name="id" value={o.id} />
                      <select name="status" defaultValue={o.status} aria-label="Where this offer stands"><option value="open">With the seller</option><option value="countered">Seller countered</option><option value="approved">Accepted</option><option value="declined">Didn&rsquo;t work out</option></select>
                      <button className="link">Save</button>
                    </form>
                    <form action={deleteOffer}><input type="hidden" name="id" value={o.id} /><button className="link">Delete</button></form>
                  </li>
                ))}
                <li>
                  <form action={addOffer} className="inline wrap-row">
                    <input type="hidden" name="deal_id" value={d.id} />
                    <input name="label" placeholder="Home address, like 12 Main St" list={`homes-${d.id}`} required />
                    <datalist id={`homes-${d.id}`}>{(d.deal_homes ?? []).filter((h) => h.address).map((h) => <option key={h.id} value={h.address!} />)}</datalist>
                    <input name="price" placeholder="Price" inputMode="numeric" required />
                    <input name="financing" placeholder="Conventional, FHA, cash" />
                    <input name="concessions" placeholder="Seller pays toward costs" inputMode="numeric" />
                    <input name="earnest_money" placeholder="Earnest money" inputMode="numeric" />
                    <input name="inspection_days" placeholder="Inspection days" inputMode="numeric" />
                    <label className="mini">Closing date<input name="close_on" type="date" /></label>
                    <button>Add offer</button>
                  </form>
                </li>
              </ul>
              <p className="muted">Add an offer once it has gone to the seller. The client sees it right away under Your offers, with where it stands. Pick a home from their list to show its photo.</p>
            </>)}

            {d.kind === "sell" && (<>
              <h3>Offers</h3>
              <ul className="rows">
                {d.offers.map((o) => (
                  <li key={o.id}>
                    <span><b>{fmt(o.price)}</b> {o.label} <span className="muted">{o.financing}</span></span>
                    <span className="muted">{o.net_to_seller == null ? "No net shown: your costs weren\u2019t filled in" : `Net about ${fmt(o.net_to_seller)}`}</span>
                    <form action={setOfferStatus} className="inline">
                      <input type="hidden" name="id" value={o.id} />
                      <select name="status" defaultValue={o.status}><option value="open">Open</option><option value="countered">Countered</option><option value="approved">Accepted</option><option value="declined">Declined</option></select>
                      <button className="link">Save</button>
                    </form>
                    <form action={deleteOffer}><input type="hidden" name="id" value={o.id} /><button className="link">Delete</button></form>
                  </li>
                ))}
                <li>
                  <form action={addOffer} className="inline wrap-row">
                    <input type="hidden" name="deal_id" value={d.id} />
                    <input name="label" placeholder="Buyer or label" />
                    <input name="price" placeholder="Price" inputMode="numeric" required />
                    <input name="financing" placeholder="Conventional, FHA, cash" />
                    <input name="concessions" placeholder="Concessions" inputMode="numeric" />
                    <input name="est_costs" placeholder="Your est. costs" inputMode="numeric" />
                    <input name="earnest_money" placeholder="Earnest money" inputMode="numeric" />
                    <input name="inspection_days" placeholder="Inspection days" inputMode="numeric" />
                    <label className="mini">Closing date<input name="close_on" type="date" /></label>
                    <button>Add offer</button>
                  </form>
                </li>
              </ul>
              <p className="muted">Net to seller is the price less concessions and your estimated costs. Leave the costs blank and no net is shown. Type 0 if there are none. The client sees these on their deal page.</p>
            </>)}
          </details>
        );
      })}
      <h2>New deal</h2>
      <div className="card"><DealForm kind={show === "buyers" ? "buy" : "sell"} /></div>
    </>
  );
}
