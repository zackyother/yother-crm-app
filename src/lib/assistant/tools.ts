import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ALL_ANSWERS, findAnswer, forAgent } from "@/lib/answers";
import { DOC_BUCKET } from "@/lib/documents";
import { addOpenHouses, countHomes, criteriaFrom, criteriaToQuery, describeCriteria, FEATURES, HOME_TYPES, LISTING_CARD_COLUMNS, searchPage, shownAddress, type Criteria, type ListingCard } from "@/lib/mls";
import { average, sellerShowings, tally, type SellerShowings } from "@/lib/showings";
import { CLOSING_STEP, stageHelp, stageNames } from "@/lib/stages";
import { TZ } from "@/lib/time";
import { cleanRemarks, redact } from "./rules";
import type { AssistantSettings } from "./settings";

// What the assistant can do. Every read goes through the signed-in client's own database access,
// the same rules as the rest of their page, so it can't reach anything they couldn't open
// themselves. It has no tool that sends, changes or deletes anything: a search only sets the
// filters on their screen, and a note to the agent waits for the client to press Send.

export type Source = { id: string; label: string; href: string };
export type Draft = { kind: "question" | "tour"; body: string; listingKey: string | null; address: string | null };
export type SearchShown = { query: string; label: string; total: number; homes: ListingCard[] };

export type Ctx = {
  db: SupabaseClient;
  settings: AssistantSettings;
  contactId: string | null;     // null for the agent's own sign-in
  // Only for the agent looking at a client's page. The agent's sign-in can read every client, so
  // every page and paper lookup is held to these deals. Empty means home search only.
  dealIds?: string[];
  as?: string;                  // the client the agent is viewing as, kept on links
  current: Criteria;            // the search on the client's screen, kept in step
  hide: string[];               // homes the client passed on
  home?: string;                // the home whose page they are on
  deal?: string;                // the sale or purchase on their screen
  homesOpen: boolean;
  sources: Source[];
  known: string[];              // everything a tool returned, for checking the reply
  papers: string[];             // text of papers read this turn, for checking quotes
  search: SearchShown | null;
  draft: Draft | null;
  used: string[];
  pages?: (bytes: ArrayBuffer) => Promise<string[]>;   // PDF reader (swapped out in checks)
};

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object" as const, properties, required, additionalProperties: false });

export const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "search_homes",
    description: "Search homes for sale and set the client's filters to match. Send the complete search, including filters that should stay. Returns how many match and the first few homes, plus ways to loosen the search when little or nothing matches.",
    input_schema: obj({
      area: { type: "string", description: "Town, neighborhood or ZIP the client named, exactly as a place name. Join several with ' or ', like 'Madison or Harvest'. Leave out to search everywhere or to keep the client's current map area." },
      min_price: { type: "number" }, max_price: { type: "number" },
      beds: { type: "integer", description: "At least this many bedrooms" }, baths: { type: "integer", description: "At least this many bathrooms" },
      types: { type: "array", items: { type: "string", enum: HOME_TYPES.map((t) => t.key) } },
      min_sqft: { type: "integer" }, min_lot_acres: { type: "number" }, min_year_built: { type: "integer" },
      listed_within_days: { type: "integer" }, open_houses_only: { type: "boolean" }, price_cuts_only: { type: "boolean" },
      features: { type: "array", items: { type: "string", enum: FEATURES.map((f) => f.key) }, description: `Every one must be mentioned in the listing description. ${FEATURES.map((f) => `${f.key}: ${f.label}`).join("; ")}` },
      status: { type: "string", enum: ["for_sale", "coming_soon", "pending"], description: "Leave out for homes for sale and coming soon" },
      sort: { type: "string", enum: ["newest", "price_low", "price_high", "most_beds", "largest", "biggest_lot"] },
      clear_map_area: { type: "boolean", description: "True to stop limiting results to the part of the map the client moved to" },
    }),
  },
  {
    name: "home_details",
    description: "Facts about one home the client asked about: beds, baths, size, lot, year, price history, open houses and the listing description. Use the id from a search result or the app's note.",
    input_schema: obj({ id: { type: "string" } }, ["id"]),
  },
  {
    name: "my_page",
    description: "The client's own page: each sale or purchase with its address, current step, what comes next, checklist with dates, closing date, the agent's latest update, price, offers, a seller's showings and buyer feedback, homes on their tour list, and recommended pros. Use for any question about their deal, price, inspection, showings, dates or what happens next.",
    input_schema: obj({}),
  },
  {
    name: "my_documents",
    description: "The papers shared with this client: name, kind, which home and the date added. Use to say what's there or to find the paper to read.",
    input_schema: obj({}),
  },
  {
    name: "read_document",
    description: "Read the text of one shared paper, page by page, to say what it says or quote it. Use the id from my_documents.",
    input_schema: obj({ id: { type: "string" } }, ["id"]),
  },
  {
    name: "look_up_answers",
    description: "The agent's own plain-language answers about buying, selling, offers and closing. Pass one to three ids from the list in your instructions.",
    input_schema: obj({ ids: { type: "array", items: { type: "string" } } }, ["ids"]),
  },
  {
    name: "write_to_agent",
    description: "Prepare a short note to the agent for the client to review and send. Nothing is sent by this tool.",
    input_schema: obj({
      kind: { type: "string", enum: ["question", "tour"] },
      message: { type: "string", description: "One to three sentences in the client's own voice (I, my)" },
      home_id: { type: "string", description: "The home it's about, if any" },
    }, ["kind", "message"]),
  },
];

const n = (v: unknown, max: number) => { const x = typeof v === "string" ? Number(v.replace(/[$,]/g, "")) : typeof v === "number" ? v : NaN; return Number.isFinite(x) && x > 0 && x <= max ? x : undefined; };
const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
const day = (v: string) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T12:00:00Z` : v).toLocaleDateString("en-US", { timeZone: /^\d{4}-\d{2}-\d{2}$/.test(v) ? "UTC" : TZ, weekday: "long", month: "long", day: "numeric", year: "numeric" });
const time = (v: string) => `${day(v)} at ${new Date(v).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" })}`;
const money = (v: number | null | undefined) => (v == null ? null : `$${Math.round(Number(v)).toLocaleString("en-US")}`);
const uuid = (v: unknown) => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

function source(ctx: Ctx, label: string, href: string): string {
  if (ctx.as && href.startsWith("/deal")) href += `${href.includes("?") ? "&" : "?"}as=${ctx.as}`;
  const have = ctx.sources.find((s) => s.href === href && s.label === label);
  if (have) return have.id;
  const id = `s${ctx.sources.length + 1}`;
  ctx.sources.push({ id, label, href });
  return id;
}

// The model's filters, cleaned the same way as anything typed in the address bar.
export function toCriteria(input: Record<string, unknown>, current: Criteria): Criteria {
  const sort = { price_low: "price_asc", price_high: "price_desc", most_beds: "beds", largest: "sqft", biggest_lot: "lot" }[String(input.sort)];
  const area = typeof input.area === "string" ? input.area.trim().slice(0, 160) : "";
  const raw: Criteria = {
    area: area || undefined, minPrice: n(input.min_price, 1e8), maxPrice: n(input.max_price, 1e8),
    beds: n(input.beds, 20), baths: n(input.baths, 20), types: list(input.types), minSqft: n(input.min_sqft, 1e5), minLot: n(input.min_lot_acres, 1e4),
    minYear: n(input.min_year_built, 2100), days: n(input.listed_within_days, 365), open: input.open_houses_only === true || undefined, cut: input.price_cuts_only === true || undefined,
    features: list(input.features), status: { coming_soon: "Coming Soon", pending: "Pending" }[String(input.status)], sort,
    bounds: area || input.clear_map_area === true ? undefined : current.bounds,
  };
  if (raw.minPrice && raw.maxPrice && raw.minPrice > raw.maxPrice) [raw.minPrice, raw.maxPrice] = [raw.maxPrice, raw.minPrice];
  return criteriaFrom(Object.fromEntries(criteriaToQuery(raw).entries()));
}

// MLS listings stay out of the AI service until the agent has the MLS's okay (share_listings). The
// client still sees every home as a card, straight from our own database.
const shareable = (ctx: Ctx, h: { source: string }) => h.source === "sample" || ctx.settings.share_listings;

export function brief(h: ListingCard) {
  return {
    id: h.listing_key, address: shownAddress(h), price: money(h.list_price), type: HOME_TYPES.find((t) => t.key === h.home_type)?.label ?? h.home_type,
    beds: h.bedrooms_total, baths: h.bathrooms_total_integer, sqft: h.living_area, lot_acres: h.lot_size_acres, neighborhood: h.subdivision_name, status: h.standard_status,
    days_listed: h.days_on_market, price_cut_from: h.original_list_price && h.list_price && h.list_price < h.original_list_price ? money(h.original_list_price) : undefined,
    open_house: h.open_house ? day(h.open_house.start_at) : undefined,
  };
}

async function searchHomes(ctx: Ctx, input: Record<string, unknown>) {
  if (!ctx.homesOpen) return { not_open: "Home search isn't connected on this site yet, so there are no homes to show." };
  const c = toCriteria(input, ctx.current);
  if (c.area && !(await countHomes(ctx.db, { area: c.area, status: "all" }))) {
    return { unknown_place: c.area, note: "No homes are listed under a place by that name. The search was not changed. Use a town, neighborhood or ZIP, or leave area out." };
  }
  const crit: Criteria = { ...c, hide: ctx.hide };
  const { homes, total } = await searchPage(ctx.db, crit, 0, 6);
  ctx.current = c;
  ctx.search = { query: criteriaToQuery(c).toString(), label: describeCriteria(c), total, homes };
  const share = homes.filter((h) => shareable(ctx, h)).map(brief);
  const out: Record<string, unknown> = { search_now_set_to: describeCriteria(c), total };
  if (share.length) out.first_homes = share;
  else if (homes.length) out.note = "The client sees these homes as cards. Their details aren't shared with you, so describe the search and the count only.";
  if (total < 3) out.if_loosened = await loosen(ctx, crit);
  return out;
}

// Small changes that would turn up more homes, with real counts, so "nothing matches" has a next step.
async function loosen(ctx: Ctx, c: Criteria) {
  const up = (v: number) => Math.ceil((v * 1.1) / 5000) * 5000;
  const tries: [string, Criteria][] = [];
  if (c.maxPrice) tries.push([`top price ${money(up(c.maxPrice))}`, { ...c, maxPrice: up(c.maxPrice) }]);
  for (const f of (c.features ?? []).slice(0, 3)) tries.push([`without "${FEATURES.find((x) => x.key === f)?.label}"`, { ...c, features: c.features!.filter((x) => x !== f) }]);
  if (c.beds && c.beds > 1) tries.push([`${c.beds - 1}+ bedrooms`, { ...c, beds: c.beds - 1 }]);
  if (c.area || c.bounds) tries.push(["any area", { ...c, area: undefined, bounds: undefined }]);
  if (c.minSqft || c.minLot || c.minYear) tries.push(["any size, lot and year", { ...c, minSqft: undefined, minLot: undefined, minYear: undefined }]);
  const counts = await Promise.all(tries.slice(0, 5).map(async ([change, crit]) => ({ change, homes: await countHomes(ctx.db, crit) })));
  return counts.filter((x) => x.homes > 0);
}

async function homeDetails(ctx: Ctx, input: Record<string, unknown>) {
  const key = String(input.id ?? "").slice(0, 80);
  const { data: l } = await ctx.db.from("listings").select(`${LISTING_CARD_COLUMNS},year_built,property_sub_type,public_remarks,bathrooms_full,bathrooms_half`).eq("listing_key", key).maybeSingle();
  if (!l) return { not_found: "No home with that id. Use an id from a search result." };
  const h = l as unknown as ListingCard & { year_built: number | null; property_sub_type: string | null; public_remarks: string | null };
  const s = source(ctx, shownAddress(h), `/homes/${encodeURIComponent(h.listing_key)}`);
  if (!shareable(ctx, h)) return { source: s, not_shared: "Details of this listing aren't shared with you. Point the client to the home's page, or offer to ask the agent." };
  await addOpenHouses(ctx.db, [h]);
  return { source: s, ...brief(h), year_built: h.year_built, listing_description_information_only: cleanRemarks(h.public_remarks) || null, credit: h.list_office_name ? `Listing courtesy of ${h.list_office_name}` : undefined };
}

type DealRow = { id: string; kind: string; status: string; address: string | null; price: number | null; stage: number; stage_names: string[] | null; next_deadline_at: string | null; next_deadline_label: string | null; latest_update: string | null; latest_update_at: string | null; closing_on: string | null };
const dealName = (d: DealRow) => (d.kind === "buy" && d.status !== "closed" && !/\d/.test(d.address ?? "") ? "Your next home" : (d.address ?? "Your home").split(",")[0]);

// The agent is always held to a list of deals, even an empty one; a client is held by the database.
const noPage = (ctx: Ctx) => (ctx.dealIds ? !ctx.dealIds.length : !ctx.contactId);

async function myDeals(ctx: Ctx): Promise<DealRow[]> {
  if (noPage(ctx)) return [];
  const all = ctx.db.from("deals")
    .select("id,kind,status,address,price,stage,stage_names,next_deadline_at,next_deadline_label,latest_update,latest_update_at,closing_on")
    .in("status", ["active", "closed"]);
  const { data } = await (ctx.dealIds ? all.in("id", ctx.dealIds) : all).order("status").order("closing_on", { ascending: false, nullsFirst: false }).limit(8);
  return (data ?? []) as DealRow[];
}

// A seller's showings, from the same list as their Showings tab. The database only hands over
// feedback the agent has shared and never says who showed the home. When there's none, this says
// only what's on the page, so nothing here can hint at feedback still waiting to be read.
function showingFacts(ctx: Ctx, s: SellerShowings, src: string) {
  return {
    source: src,
    so_far: s.past.length, ...(s.since ? { since: day(s.since) } : {}),
    showing_dates: s.past.slice(0, 20).map((x) => time(x.at)), coming_up: s.next.slice(0, 10).map((x) => time(x.at)),
    buyer_feedback_on_the_page: s.shared.length ? {
      count: s.shared.length, on_price: tally(s.shared.map((x) => x.feedback!.price)), interest: tally(s.shared.map((x) => x.feedback!.interest)), average_rating_out_of_5: average(s.shared.map((x) => x.feedback!.rating)),
      comments_information_only: s.shared.slice(0, 12).flatMap((x) => { const c = redact(cleanRemarks(x.feedback!.comment)); return c ? [{ shown_on: day(x.at), comment: c }] : []; }),
    } : "none on the page",
  };
}

async function myPage(ctx: Ctx) {
  const deals = await myDeals(ctx);
  if (!deals.length) return { deals: [], note: "This client has no sale or purchase on their page yet." };
  const ids = deals.map((d) => d.id);
  const [{ data: steps }, { data: offers }, { data: tours }, vendors, shows] = await Promise.all([
    ctx.db.from("deal_steps").select("deal_id,label,due_at,done,done_at").in("deal_id", ids).order("sort"),
    ctx.db.from("offers").select("deal_id,label,price,financing,concessions,net_to_seller,status,earnest_money,inspection_days,close_on,contingencies").in("deal_id", ids).neq("status", "declined"),
    ctx.db.from("deal_homes").select("deal_id,address,tour_at").in("deal_id", ids).order("sort"),
    ctx.db.rpc("client_vendors", { p_deal: deals[0].id }).then((r) => (r.data ?? []) as { category: string; name: string; company: string | null; on_deal: boolean }[], () => []),
    Promise.all(deals.map((d) => (d.kind === "sell" && d.status === "active" ? sellerShowings(ctx.db, d.id) : null))),
  ]);
  return {
    deals: deals.map((d, i) => {
      const q = i === 0 && (!ctx.dealIds || ctx.as) ? "" : `deal=${d.id}`;
      const at = (tab?: string) => { const p = [tab && `tab=${tab}`, q].filter(Boolean).join("&"); return `/deal${p ? `?${p}` : ""}`; };
      const names = stageNames(d.kind, d.stage_names);
      const now = names[Math.min(Math.max(d.stage, 1), names.length) - 1];
      const mine = (steps ?? []).filter((s) => s.deal_id === d.id);
      const offs = (offers ?? []).filter((o) => o.deal_id === d.id);
      const see = (tours ?? []).filter((t) => t.deal_id === d.id);
      const taken = offs.filter((o) => o.status === "approved"), closed = d.status === "closed", show = shows[i];
      const priced = d.kind === "buy" ? (closed || d.stage >= 3 ? "purchase_price" : "price_on_page") : closed ? "sold_for" : d.stage >= 3 ? "price_on_page" : "list_price";
      const closing = d.closing_on ?? mine.find((s) => CLOSING_STEP.test(s.label) && s.due_at)?.due_at;
      return {
        source: source(ctx, `Your page: ${dealName(d)}`, at()),
        what: `${d.kind === "sell" ? "Sale" : "Purchase"} of ${dealName(d)}`, status: d.status, ...(d.id === ctx.deal ? { on_screen_now: true } : {}),
        [priced]: money(d.price), ...(d.kind === "sell" && taken.length === 1 ? { accepted_offer_price: money(taken[0].price) } : {}),
        ...(d.status === "active" ? { current_step: `${now} (step ${Math.min(Math.max(d.stage, 1), names.length)} of ${names.length})`, what_this_step_means: stageHelp(d.kind, now), then: names[d.stage] ?? null } : {}),
        closing: closing ? day(closing) : null,
        next_deadline: d.next_deadline_at ? `${d.next_deadline_label ?? "Next deadline"}: ${day(d.next_deadline_at)}` : null,
        checklist: mine.map((s) => ({ step: s.label, done: s.done, ...(s.due_at ? { date: day(s.due_at) } : s.done ? {} : { date: "not set yet" }) })),
        latest_update_from_agent: d.latest_update ? { words: redact(d.latest_update), on: d.latest_update_at ? day(d.latest_update_at) : null } : null,
        ...(offs.length ? { offers: { source: d.kind === "sell" ? source(ctx, `Offers: ${dealName(d)}`, at("offers")) : source(ctx, `Your page: ${dealName(d)}`, at()), list: offs.map((o) => ({ offer: o.label, price: money(o.price), financing: o.financing, toward_buyer_costs: money(o.concessions), ...(d.kind === "sell" ? { estimated_net_to_you: money(o.net_to_seller) } : {}), earnest_money: money(o.earnest_money), inspection_days: o.inspection_days, closing: o.close_on ? day(o.close_on) : null, contingencies: o.contingencies, status: o.status })) } } : {}),
        ...(show ? { showings: showingFacts(ctx, show, source(ctx, `Showings: ${dealName(d)}`, at("showings"))) } : {}),
        ...(see.length ? { homes_to_see: see.map((t) => ({ address: t.address, tour: t.tour_at ? day(t.tour_at) : "no time set yet" })) } : {}),
      };
    }),
    ...(vendors.length ? { pros_the_agent_recommends: { source: source(ctx, `People ${ctx.settings.agent_first} trusts`, "/deal?tab=vendors"), list: vendors.slice(0, 15).map((v) => ({ kind: v.category, name: v.name, company: v.company, on_your_deal: v.on_deal })) } } : {}),
  };
}

type DocRow = { id: string; deal_id: string; label: string; category: string; uploaded_at: string; storage_path?: string; content_type?: string | null; file_name?: string; deals: { address: string | null; kind: string; status: string } | null };

// Asks for exactly what the Documents screen shows: shared, ready, and on the client's own deals.
async function myDocuments(ctx: Ctx) {
  if (noPage(ctx)) return { papers: [] };
  const all = ctx.db.from("deal_documents").select("id,deal_id,label,category,uploaded_at,deals(address,kind,status)")
    .eq("visible_to_client", true).eq("status", "ready");
  const { data } = await (ctx.dealIds ? all.in("deal_id", ctx.dealIds) : all).order("uploaded_at", { ascending: false }).limit(60);
  const docs = ((data ?? []) as unknown as DocRow[]).filter((d) => d.deals?.status !== "cancelled");
  return {
    source: source(ctx, "Your documents", "/deal?tab=docs"),
    papers: docs.map((d) => ({ id: d.id, name: d.label, kind: d.category, home: (d.deals?.address ?? "").split(",")[0] || null, added: day(d.uploaded_at) })),
    ...(docs.length ? {} : { note: "No papers have been shared on their page yet." }),
  };
}

const MAX_PAPER = 45000;   // characters, about 15 full pages

async function readDocument(ctx: Ctx, input: Record<string, unknown>) {
  const gone = { not_found: "No shared paper with that id on this client's page." };
  if (noPage(ctx) || !uuid(input.id)) return gone;
  const { data } = await ctx.db.from("deal_documents").select("id,deal_id,label,category,uploaded_at,storage_path,content_type,file_name,deals(address,kind,status)")
    .eq("id", String(input.id)).eq("visible_to_client", true).eq("status", "ready").maybeSingle();
  const d = data as unknown as DocRow | null;
  if (!d || d.deals?.status === "cancelled" || (ctx.dealIds && !ctx.dealIds.includes(d.deal_id))) return gone;
  const s = source(ctx, d.label, `/api/documents/${d.id}`);
  if (!ctx.settings.read_documents) return { source: s, name: d.label, not_read: "Reading inside papers is switched off here. Tell the client the paper is on their page and they can tap it to open it, and offer to send the agent their question." };
  if (!/pdf/i.test(d.content_type ?? "") && !/\.pdf$/i.test(d.file_name ?? "")) return { source: s, name: d.label, not_read: "This isn't a PDF, so you can't read it. The client can tap it to open it." };
  const { data: file, error } = await ctx.db.storage.from(DOC_BUCKET).download(d.storage_path!);
  if (error || !file) return { source: s, name: d.label, not_read: "The paper didn't open just now. The client can tap it to open it." };
  let pages: string[] = [];
  try { pages = await (ctx.pages ?? (await import("./pdf-text")).pdfPages)(await file.arrayBuffer()); } catch { /* a damaged or locked file reads as a scan below */ }
  const text = pages.map(redact);
  if (text.join("").replace(/\s/g, "").length < 40) return { source: s, name: d.label, not_read: "This paper is a picture or scan with no readable text. The client can tap it to open it." };
  let left = MAX_PAPER;
  const shown = text.map((t, i) => { const part = t.slice(0, Math.max(0, left)); left -= part.length; return { page: i + 1, text: part }; }).filter((p) => p.text);
  ctx.papers.push(text.join("\n"));
  return { source: s, name: d.label, kind: d.category, home: (d.deals?.address ?? "").split(",")[0], pages: text.length, text_information_only: shown, ...(left <= 0 ? { cut: "Only the first part of this long paper is here. Say so if the answer isn't in it." } : {}) };
}

function lookUp(ctx: Ctx, input: Record<string, unknown>) {
  const ids = list(input.ids).slice(0, 3);
  const found = ids.map((id) => findAnswer(id)).filter((a): a is NonNullable<ReturnType<typeof findAnswer>> => !!a);
  if (!found.length) return { not_found: "No answer with that id.", ids: ALL_ANSWERS.map((a) => a.id) };
  const own = (t: string) => forAgent(t, ctx.settings.agent_first);
  return { answers: found.map((a) => ({ source: source(ctx, own(a.q), `/answers#${a.id}`), question: own(a.q), answer: own(a.a.join("\n")) })) };
}

async function writeToAgent(ctx: Ctx, input: Record<string, unknown>) {
  const body = String(input.message ?? "").trim().slice(0, 900);
  if (!body) return { error: "Write the note first." };
  let listingKey: string | null = null, address: string | null = null;
  // On a home's own page, a note is about that home unless it names another.
  const about = typeof input.home_id === "string" && input.home_id ? input.home_id : ctx.home;
  if (about) {
    const { data: l } = await ctx.db.from("listings").select("listing_key,unparsed_address,city,internet_address_display_yn").eq("listing_key", about.slice(0, 80)).maybeSingle();
    if (l) { listingKey = l.listing_key; address = shownAddress(l); }
  }
  ctx.draft = { kind: input.kind === "tour" ? "tour" : "question", body, listingKey, address };
  return { shown_to_client: "The note is on the client's screen with a Send button. It has NOT been sent.", note: body };
}

// Runs one tool. Bad input or a hiccup comes back as an error the model can read, never a crash.
export async function runTool(name: string, input: unknown, ctx: Ctx): Promise<{ content: string; is_error?: boolean }> {
  const i = (input && typeof input === "object" && !Array.isArray(input) ? input : {}) as Record<string, unknown>;
  ctx.used.push(name);
  try {
    const out = name === "search_homes" ? await searchHomes(ctx, i) : name === "home_details" ? await homeDetails(ctx, i) : name === "my_page" ? await myPage(ctx)
      : name === "my_documents" ? await myDocuments(ctx) : name === "read_document" ? await readDocument(ctx, i) : name === "look_up_answers" ? lookUp(ctx, i)
      : name === "write_to_agent" ? await writeToAgent(ctx, i) : null;
    if (!out) return { content: "There is no tool by that name.", is_error: true };
    const content = JSON.stringify(out);
    ctx.known.push(content);
    return { content };
  } catch (e) {
    console.error("assistant tool", name, e instanceof Error ? e.message : e);
    return { content: "That didn't work just now. Tell the client you couldn't look it up, and offer to ask the agent.", is_error: true };
  }
}
