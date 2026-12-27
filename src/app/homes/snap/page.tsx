import { redirect } from "next/navigation";
import { signedIn, signInCookie, supabaseServer } from "@/lib/supabase-server";
import { getMlsSettings, homesLoaded } from "@/lib/mls";
import { isStaging } from "@/lib/staging";
import { offerDeals } from "@/lib/snap-context";
import { SNAP, who } from "@/lib/snap-wording";
import { IdxFooter } from "@/components/idx";
import { PortalTabs } from "@/components/portal-tabs";
import { TrackView } from "@/components/track";
import { toursDeal } from "@/lib/tours-tab";
import { PRETEND } from "./practice";
import Snap, { type KeptPicture } from "./snap";

export const metadata = { title: `${SNAP.title} · Zack Yother` };

// Standing in front of a home for sale: take a picture, see its listing, ask to go inside or start an
// offer. Opened from the camera in the Homes search box and from a buyer's home page.
export default async function SnapPage({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  const { theme } = await searchParams;
  if (!(await signInCookie())) redirect("/login?next=/homes/snap");
  const sb = await supabaseServer();
  const [{ user, me: profile }, settings, inventory, { count: samples }, { data: all }, toursFor] = await Promise.all([
    signedIn(),
    getMlsSettings(sb),
    homesLoaded(sb),
    sb.from("listings").select("listing_key", { count: "exact", head: true }).eq("source", "sample"),
    sb.from("deals").select("kind,status").in("status", ["active", "closed"]).limit(5),
    toursDeal(sb),
  ]);
  if (!user) redirect("/login?next=/homes/snap");
  if (!inventory) redirect("/homes");          // no homes in the search yet (live site before the feed)
  const isAgent = profile?.role === "agent";
  const contactId = isAgent ? null : ((profile?.contact_id as string | null) ?? null);
  const [deals, { data: pictures }] = await Promise.all([
    offerDeals(sb, contactId),
    contactId ? sb.from("home_pictures").select("id,listing_key,address").eq("contact_id", contactId).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
  ]);
  return (
    <div className="p-shell sn" data-theme={theme === "dark" || theme === "light" ? theme : undefined}>
      {!isAgent && <TrackView action="snap" />}
      <Snap who={who(settings)} settings={{ agent_name: settings.agent_name, brokerage_name: settings.brokerage_name }} deals={deals} pictures={(pictures ?? []) as KeptPicture[]}
        canSend={!!contactId} isAgent={isAgent} pretend={isStaging() ? PRETEND : null}
        idxFooter={<IdxFooter settings={settings} sampleOnly={samples === inventory} />} />
      <PortalTabs current="homes" selling={!!all?.some((d) => d.kind === "sell" && d.status === "active")} tours={!isAgent && toursFor} hasDeal={!!all?.length} />
    </div>
  );
}
