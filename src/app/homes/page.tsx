import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { signupOpen } from "@/lib/staging";
import {
  countNewSince, criteriaFrom, criteriaFromSaved, criteriaToQuery, getMlsSettings, searchPage, searchPins, type Criteria,
} from "@/lib/mls";
import { IdxFooter } from "@/components/idx";
import { dashboardName } from "@/app/deal/card-bits";
import { PortalTabs } from "@/components/portal-tabs";
import { TrackView } from "@/components/track";
import { assistantInfo } from "@/lib/assistant/info";
import HomeSearch from "./search";
import type { SavedSearch } from "./actions";

type SP = Record<string, string | undefined>;
const SEARCH_KEYS = ["area", "min", "max", "beds", "baths", "types", "sqft", "lot", "year", "days", "open", "cut", "feat", "status", "sort", "bounds", "picks"];

export const metadata = { title: "Homes for sale · Zack Yother" };

// Home search for everyone with an account: buyers, sellers, past clients and new sign-ups.
// Reads only our own listings table, so it works the same with sample homes or the live MLS feed.
export default async function Homes({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login?next=/homes");

  let { data: profile } = await sb.from("profiles").select("contact_id, role").eq("id", user.id).maybeSingle();
  if (!profile && signupOpen()) {
    // A brand-new account that skipped /welcome: finish it here.
    await sb.rpc("claim_self_signup", { p_name: null, p_interest: null });
    ({ data: profile } = await sb.from("profiles").select("contact_id, role").eq("id", user.id).maybeSingle());
  }
  const contactId = (profile?.contact_id as string | null) ?? null;
  const isAgent = profile?.role === "agent";

  const [settings, { data: deals }, { data: reactions }, { data: searches }, { data: state }, { data: firstName }, { count: inventory }, { data: placeRows }] = await Promise.all([
    getMlsSettings(sb),
    sb.from("deals").select("id,kind,status,market_area,address").in("status", ["active", "closed"]).order("status").limit(5),
    contactId ? sb.from("listing_reactions").select("listing_key, reaction").eq("contact_id", contactId) : Promise.resolve({ data: [] as { listing_key: string; reaction: string }[] }),
    contactId ? sb.from("saved_searches").select("id, name, criteria, last_seen_at").eq("contact_id", contactId).order("created_at") : Promise.resolve({ data: [] as { id: string; name: string; criteria: unknown; last_seen_at: string }[] }),
    contactId ? sb.from("home_search_state").select("criteria, view").eq("contact_id", contactId).maybeSingle() : Promise.resolve({ data: null }),
    sb.rpc("my_first_name"),
    sb.from("listings").select("listing_key", { count: "exact", head: true }),
    sb.from("listings").select("city, subdivision_name").in("standard_status", ["Active", "Coming Soon", "Pending", "Active Under Contract"]).limit(3000),
  ]);

  // Which search to open: the address bar first; else the client's last search; else, for a
  // seller, homes for sale in their own area ("see what's selling near you"); else everything.
  const fromUrl = SEARCH_KEYS.some((k) => sp[k]);
  let c: Criteria;
  let view: "list" | "map" = sp.view === "map" ? "map" : "list";
  if (fromUrl) c = criteriaFrom(sp);
  else if (state?.criteria && Object.keys(state.criteria as object).length) {
    c = criteriaFromSaved(state.criteria);
    if (!sp.view && state.view === "map") view = "map";
  } else {
    const sell = isAgent ? null : (deals ?? []).find((d) => d.kind === "sell" && d.status === "active");
    c = sell?.market_area ? { area: String(sell.market_area).slice(0, 80) } : {};
  }

  const picks: Record<string, "like" | "pass"> = {};
  for (const r of reactions ?? []) picks[r.listing_key] = r.reaction as "like" | "pass";
  const crit: Criteria = { ...c };
  if (c.picks === "like" || c.picks === "pass") crit.keys = Object.entries(picks).filter(([, r]) => r === c.picks).map(([k]) => k);
  else crit.hide = Object.entries(picks).filter(([, r]) => r === "pass").map(([k]) => k);

  const [first, pins, saved] = await Promise.all([
    searchPage(sb, crit, 0),
    searchPins(sb, crit),
    Promise.all((searches ?? []).map(async (s): Promise<SavedSearch> => {
      const sc = criteriaFromSaved(s.criteria);
      return { id: s.id, name: s.name, query: criteriaToQuery(sc).toString(), isNew: s.last_seen_at ? await countNewSince(sb, sc, s.last_seen_at) : 0 };
    })),
  ]);

  const places = [...new Set((placeRows ?? []).flatMap((r) => [r.city, r.subdivision_name]).filter((x): x is string => !!x))].sort().slice(0, 300);
  const sampleOnly = first.homes.length > 0 && first.homes.every((h) => h.source === "sample");
  const theme = sp.theme === "dark" || sp.theme === "light" ? sp.theme : undefined;
  const hasDeal = !!deals?.length;
  const selling = !!deals?.some((d) => d.kind === "sell" && d.status === "active");

  const assistant = await assistantInfo(sb, { user, page: "homes", client: !!contactId && !isAgent, homesOpen: !!inventory, replay: sp.assistant === "new" });

  return (
    <HomeSearch
        initial={{ c, view, homes: first.homes, total: first.total, pins }}
        picks={picks}
        saved={saved}
        canReact={!!contactId && !isAgent}
        isAgent={isAgent}
        showSold={settings.show_sold}
        places={places}
        welcome={sp.welcome === "1" ? { name: (firstName as string | null) ?? null } : null}
        dashboard={isAgent ? null : dashboardName(firstName as string | null)}
        inventoryEmpty={!inventory}
        sampleOnly={sampleOnly}
        idxFooter={<IdxFooter settings={settings} sampleOnly={sampleOnly} />}
        tabs={<><PortalTabs current="homes" selling={selling} hasDeal={hasDeal} />{!isAgent && <TrackView action="homes" />}</>}
        theme={theme}
        assistant={assistant}
      />
  );
}
