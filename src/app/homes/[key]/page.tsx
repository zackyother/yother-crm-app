import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { getMlsSettings, shownAddress } from "@/lib/mls";
import { IdxFooter, ListingCredit, ListingPhoto, SampleBadge, StatusBadge } from "@/components/idx";
import { PortalTabs } from "@/components/portal-tabs";
import { Reactions } from "../reactions";

const money = (v: number | null) => (v == null ? "Price on request" : v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));
const ZACK_SMS = "sms:+12567835077";
const ask = (text: string) => `${ZACK_SMS}?&body=${encodeURIComponent(text)}`;

// One home: photos, facts, open houses, the listing brokerage credit and the MLS disclaimer.
export default async function HomeDetail({ params }: { params: Promise<{ key: string }> }) {
  const { key: raw } = await params;
  const key = decodeURIComponent(raw);
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect(`/login?next=/homes/${encodeURIComponent(key)}`);

  const [{ data: l }, { data: media }, { data: opens }, settings, { data: profile }, { data: deals }] = await Promise.all([
    sb.from("listings").select("*").eq("listing_key", key).maybeSingle(),
    sb.from("listing_media").select("media_url, short_description").eq("listing_key", key).order("sort").limit(40),
    sb.from("open_houses").select("start_at, end_at").eq("listing_key", key).gte("end_at", new Date().toISOString()).order("start_at").limit(3),
    getMlsSettings(sb),
    sb.from("profiles").select("contact_id").eq("id", user.id).single(),
    sb.from("deals").select("kind,status").in("status", ["active", "closed"]).order("status").limit(1), // closed deals keep the Home and Documents tabs
  ]);
  if (!l) notFound();
  const { data: reaction } = profile?.contact_id
    ? await sb.from("listing_reactions").select("reaction").eq("contact_id", profile.contact_id).eq("listing_key", key).maybeSingle()
    : { data: null };

  const address = shownAddress(l);
  const photos = media?.length ? media : [{ media_url: l.primary_photo_url, short_description: null }];
  const sold = l.standard_status === "Closed";
  const facts: [string, string | null][] = [
    ["Beds", l.bedrooms_total?.toString() ?? null],
    ["Baths", l.bathrooms_total_integer != null ? `${l.bathrooms_full ?? l.bathrooms_total_integer} full${l.bathrooms_half ? `, ${l.bathrooms_half} half` : ""}` : null],
    ["Living area", l.living_area ? `${Number(l.living_area).toLocaleString()} sq ft` : null],
    ["Lot", l.lot_size_acres ? `${l.lot_size_acres} acres` : null],
    ["Year built", l.year_built?.toString() ?? null],
    ["Neighborhood", l.subdivision_name],
    ["Type", l.property_sub_type ?? l.property_type],
    [sold ? "Sold on" : "Days on market", sold ? l.close_date : l.days_on_market?.toString() ?? null],
    ["MLS #", l.listing_id],
  ];
  const reduced = !sold && l.original_list_price && l.list_price && l.list_price < l.original_list_price;

  return (
    <div className="p-shell">
      <div className="p-hero-photo">
        <div className="h-gallery" aria-label={`${photos.length} photos, swipe to see more`}>
          {photos.map((p, i) => <ListingPhoto key={i} url={p.media_url} alt={p.short_description || `${address}, photo ${i + 1}`} className="h-gallery-img" />)}
        </div>
        <Link href="/homes" className="h-back" aria-label="Back to homes">‹ Homes</Link>
        {photos.length > 1 && <span className="h-count">{photos.length} photos</span>}
      </div>
      <main className="p-main">
        <section className="p-card">
          <div className="h-badges h-badges-inline"><StatusBadge status={l.standard_status} />{l.source === "sample" && <SampleBadge />}{reduced && <span className="h-badge h-badge-new">Price cut</span>}</div>
          <span className="h-price h-price-lg">{money(sold ? l.close_price ?? l.list_price : l.list_price)}</span>
          {reduced && <span className="p-sub">Was {money(l.original_list_price)}</span>}
          <span className="h-addr">{address}{l.postal_code ? ` ${l.postal_code}` : ""}</span>
          {profile?.contact_id && <Reactions listingKey={l.listing_key} reaction={reaction?.reaction} back={`/homes/${encodeURIComponent(key)}`} />}
        </section>

        {!!opens?.length && (
          <section className="p-note">
            <span><b>Open house</b><br />{opens.map((o) => fmtRange(o.start_at, o.end_at)).join(" · ")}</span>
          </section>
        )}

        <section className="p-card p-table">
          {facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><span>{k}</span><span>{v}</span></div>)}
        </section>

        {l.public_remarks && <section className="p-card"><h2>About this home</h2><p className="p-body">{l.public_remarks}</p></section>}

        <div className="p-actions">
          <a className="p-btn2" href={ask(`Question about ${address}: `)}>Ask Zack</a>
          {!sold && <a className="p-btn" href={ask(`I'd like to see ${address}. `)}>Ask to tour</a>}
        </div>

        <ListingCredit office={l.list_office_name} agent={l.list_agent_full_name} sample={l.source === "sample"} />
        <IdxFooter settings={settings} sampleOnly={l.source === "sample"} />
      </main>
      <PortalTabs current="homes" selling={deals?.[0]?.kind === "sell" && deals?.[0]?.status === "active"} hasDeal={!!deals?.length} />
    </div>
  );
}

function fmtRange(a: string | null, b: string | null) {
  if (!a) return "";
  const o: Intl.DateTimeFormatOptions = { timeZone: "America/Chicago" };
  const day = new Date(a).toLocaleDateString("en-US", { ...o, weekday: "short", month: "short", day: "numeric" });
  const t = (x: string) => new Date(x).toLocaleTimeString("en-US", { ...o, hour: "numeric", minute: "2-digit" });
  return `${day}, ${t(a)}${b ? `–${t(b)}` : ""}`;
}
