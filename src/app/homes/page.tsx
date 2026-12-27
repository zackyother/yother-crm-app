import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { signedIn, signInCookie, supabaseServer } from "@/lib/supabase-server";
import { signupOpen } from "@/lib/staging";
import {
  countNewSince, criteriaFrom, criteriaFromSaved, criteriaToQuery, getMlsSettings, homesLoaded, searchPage, searchPins, type Criteria,
} from "@/lib/mls";
import { IdxFooter } from "@/components/idx";
import { dashboardName } from "@/app/deal/card-bits";
import { PortalTabs } from "@/components/portal-tabs";
import { TrackView } from "@/components/track";
import { toursDeal } from "@/lib/tours-tab";
import { assistantInfo } from "@/lib/assistant/info";
import { loadSettings } from "@/lib/assistant/settings";
import HomeSearch from "./search";
import type { SavedSearch } from "./actions";

type SP = Record<string, string | undefined>;
const SEARCH_KEYS = ["area", "min", "max", "beds", "baths", "types", "sqft", "lot", "year", "days", "open", "cut", "feat", "status", "sort", "bounds", "picks", "all"];

export const metadata = { title: "Homes for sale · Zack Yother" };

// Home search for everyone with an account: buyers, sellers, past clients and new sign-ups.
// Reads only our own listings table, so it works the same with sample homes or the live MLS feed.
export default async function Homes({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  if (!(await signInCookie())) redirect("/login?next=/homes");
  const sb = await supabaseServer();

  // Everything the screen needs besides the homes themselves, asked for at once. A client's sign-in
  // reads only their own hearts and searches, so these don't have to wait to learn who they are. Zack's
  // reads everyone's, and his own look uses none of them.
  const [who, settings, { data: deals }, { data: allPicks }, { data: allSearches }, { data: states }, { data: firstName }, inventory, toursFor] = await Promise.all([
    signedIn(),
    getMlsSettings(sb),
    sb.from("deals").select("id,kind,status,market_area,address").in("status", ["active", "closed"]).order("status").limit(5),
    sb.from("listing_reactions").select("listing_key, reaction, contact_id"),
    sb.from("saved_searches").select("id, name, criteria, last_seen_at, contact_id").order("created_at"),
    sb.from("home_search_state").select("criteria, view, contact_id"),
    sb.rpc("my_first_name"),
    homesLoaded(sb),
    toursDeal(sb),
    loadSettings(sb),
  ]);
  const { user } = who;
  if (!user) redirect("/login?next=/homes");
  let profile = who.me;
  if (!profile && signupOpen()) {
    // A brand-new account that skipped /welcome: finish it here.
    await sb.rpc("claim_self_signup", { p_name: null, p_interest: null });
    ({ data: profile } = await sb.from("profiles").select("contact_id, role").eq("id", user.id).maybeSingle());
  }
  const contactId = profile?.contact_id ?? null;
  const isAgent = profile?.role === "agent";
  const mine = <T extends { contact_id: string }>(rows: T[] | null) => (rows ?? []).filter((r) => !!contactId && r.contact_id === contactId);
  const reactions = mine(allPicks), searches = mine(allSearches), state = mine(states)[0];

  // Which search to open: the address bar first; else the client's last search; else, for a
  // seller, homes for sale in their own area ("see what's selling near you"); else everything.
  const fromUrl = SEARCH_KEYS.some((k) => sp[k]);
  const last = state?.criteria && Object.keys(state.criteria as object).length ? criteriaFromSaved(state.criteria) : null;
  let c: Criteria;
  let view: "list" | "map" = sp.view === "map" ? "map" : "list";
  if (fromUrl) c = criteriaFrom(sp);
  else if (last) {
    c = last;
    if (!sp.view && state.view === "map") view = "map";
  } else {
    const sell = isAgent ? null : (deals ?? []).find((d) => d.kind === "sell" && d.status === "active");
    c = sell?.market_area ? { area: String(sell.market_area).slice(0, 80) } : {};
  }

  const picks: Record<string, "like" | "pass"> = {};
  for (const r of reactions) picks[r.listing_key] = r.reaction as "like" | "pass";
  const crit: Criteria = { ...c };
  if (c.picks === "like" || c.picks === "pass") crit.keys = Object.entries(picks).filter(([, r]) => r === c.picks).map(([k]) => k);
  else crit.hide = Object.entries(picks).filter(([, r]) => r === "pass").map(([k]) => k);

  const [first, pins, saved, assistant] = await Promise.all([
    searchPage(sb, crit),
    searchPins(sb, crit),
    Promise.all(searches.map(async (s): Promise<SavedSearch> => {
      const sc = criteriaFromSaved(s.criteria);
      return { id: s.id, name: s.name, query: criteriaToQuery(sc).toString(), isNew: s.last_seen_at ? await countNewSince(sb, sc, s.last_seen_at) : 0 };
    })),
    assistantInfo(sb, { user, page: "homes", client: !!contactId && !isAgent, homesOpen: !!inventory, replay: sp.assistant === "new" }),
  ]);

  const sampleOnly = first.homes.length > 0 && first.homes.every((h) => h.source === "sample");
  const theme = sp.theme === "dark" || sp.theme === "light" ? sp.theme : undefined;
  const hasDeal = !!deals?.length;
  const selling = !!deals?.some((d) => d.kind === "sell" && d.status === "active");

  return (
    <HomeSearch
        initial={{ c, view, homes: first.homes, total: first.total, pins }}
        picks={picks}
        saved={saved}
        canReact={!!contactId && !isAgent}
        isAgent={isAgent}
        showSold={settings.show_sold}
        visit={randomUUID()}
        asked={fromUrl}
        before={fromUrl && last ? last : {}}
        welcome={sp.welcome === "1" ? { name: (firstName as string | null) ?? null } : null}
        dashboard={isAgent ? null : dashboardName(firstName as string | null)}
        inventoryEmpty={!inventory}
        sampleOnly={sampleOnly}
        idxFooter={<IdxFooter settings={settings} sampleOnly={sampleOnly} />}
        tabs={<><PortalTabs current="homes" selling={selling} tours={!isAgent && toursFor} hasDeal={hasDeal} />{!isAgent && <TrackView action="homes" />}</>}
        theme={theme}
        assistant={assistant}
      />
  );
}
