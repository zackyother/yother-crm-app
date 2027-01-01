import { cache } from "react";
import type { supabaseServer } from "@/lib/supabase-server";
import { findAnswer } from "@/lib/answers";
import { InfoTip } from "./info-tip";
import { VendorButton } from "./vendor-button";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
type Vendor = { id: string; category: string; name: string; company: string | null; phone: string | null; email: string | null; blurb: string | null; on_deal: boolean };

const telOf = (p: string) => p.replace(/[^\d+]/g, "");
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// Asked once per page. With nobody added, the card and the links to it stay hidden, so clients never
// land on an empty "Coming soon" page.
export const clientVendors = cache(async (sb: SB, dealId: string): Promise<Vendor[]> => ((await sb.rpc("client_vendors", { p_deal: dealId })).data ?? []) as Vendor[]);

// "People Zack trusts": vendors he recommends, grouped by what they do. Anyone working on this
// deal comes first. A short, scannable card beats a directory: name, company, one line on why,
// and big tap targets, so a client can call the inspector from the parking lot.
export async function Vendors({ sb, dealId, limit, focus, bare, moreHref = "/deal?tab=vendors" }: { sb: SB; dealId: string; limit?: number; focus?: string | null; bare?: boolean; moreHref?: string }) {
  const vendors = await clientVendors(sb, dealId);
  if (!vendors.length) return null;
  // On your deal first, then whoever fits the client's current step, then everyone else.
  const rank = (v: Vendor) => (v.on_deal ? 0 : v.category === focus ? 1 : 2);
  const sorted = vendors.map((v, i) => ({ v, i })).sort((a, b) => rank(a.v) - rank(b.v) || a.i - b.i).map((x) => x.v);
  const shown = limit ? sorted.slice(0, limit) : sorted;
  const groups: [string, Vendor[]][] = [];
  for (const v of shown) {
    const key = v.on_deal ? "On your deal" : v.category === focus ? `${v.category} · for this step` : v.category;
    const g = groups.find(([k]) => k === key);
    if (g) g[1].push(v); else groups.push([key, [v]]);
  }
  const check = bare ? findAnswer("hiring-a-pro") : null;
  return (
    <section className="p-card c-vendors" aria-labelledby="vendors-h">
      <div className="p-row">
        <h2 id="vendors-h" className={bare ? "sr-only" : undefined}>People Zack trusts</h2>
        {limit && vendors.length > limit && <a className="c-more" href={moreHref}>See all {vendors.length}</a>}
      </div>
      <p className="p-sub c-lead">Local pros Zack has worked with and recommends. You&rsquo;re always free to choose your own.</p>
      {check && <p className="c-vcheck">Before you hire anyone <InfoTip label="what to check before you hire" title={check.q} lines={check.short ?? check.a} answerId={check.id} topic="after" name={check.q} fine="General information, not advice." ask="Hi Zack, a question about hiring someone: " /></p>}
      {groups.map(([cat, list]) => (
        <div key={cat} className="c-vgroup">
          <span className="c-kicker">{cat}</span>
          {list.map((v) => (
            <div key={v.id} className="c-vendor">
              <span className="c-vmark" aria-hidden="true">{initials(v.company || v.name)}</span>
              <div className="c-vtext">
                <b>{v.name}</b>
                <span className="p-sub">{[v.company, v.on_deal ? v.category : null].filter(Boolean).join(" · ")}</span>
                {v.blurb && <span className="c-vblurb">{v.blurb}</span>}
              </div>
              <div className="c-vbtns">
                {v.phone && <VendorButton vendor={v.id} deal={dealId} action="call" href={`tel:${telOf(v.phone)}`} label={`Call ${v.name}`} />}
                {v.phone && <VendorButton vendor={v.id} deal={dealId} action="text" href={`sms:${telOf(v.phone)}`} label={`Text ${v.name}`} />}
                {v.email && <VendorButton vendor={v.id} deal={dealId} action="email" href={`mailto:${v.email}`} label={`Email ${v.name}`} />}
              </div>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
