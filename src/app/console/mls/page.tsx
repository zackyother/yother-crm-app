import { requireAgent } from "@/lib/supabase-server";
import { feedReady, getMlsSettings, hasCredentials } from "@/lib/mls";
import { isStaging } from "@/lib/staging";
import { showCentral } from "@/lib/time";
import { removeSamples, saveMlsSettings, setFeed, syncNow } from "./actions";

// MLS feed: the switch, the settings that control what clients see, and the last sync.
export default async function MlsPage() {
  const { sb } = await requireAgent();
  const s = await getMlsSettings(sb);
  const [{ count: total }, { count: samples }, { count: reactions }] = await Promise.all([
    sb.from("listings").select("listing_key", { count: "exact", head: true }),
    sb.from("listings").select("listing_key", { count: "exact", head: true }).eq("source", "sample"),
    sb.from("listing_reactions").select("listing_key", { count: "exact", head: true }),
  ]);
  const creds = hasCredentials();
  const ready = feedReady(s);

  return (
    <>
      <h1>MLS feed</h1>
      <div className="tiles">
        <div><b>{s.feed_enabled ? (ready ? "On" : "On, waiting") : "Off"}</b><span>Feed switch</span></div>
        <div><b>{(total ?? 0) - (samples ?? 0)}</b><span>MLS listings{samples ? ` (+${samples} sample)` : ""}</span></div>
        <div><b>{reactions ?? 0}</b><span>Client likes and passes</span></div>
      </div>

      <article className="card">
        <h2>Plug-in checklist</h2>
        <ul className="rows">
          <li><span>{creds ? "✓" : "○"} Feed login saved in Vercel (MLS_API_TOKEN, or MLS_TOKEN_URL + MLS_CLIENT_ID + MLS_CLIENT_SECRET)</span></li>
          <li><span>{s.api_base_url ? "✓" : "○"} Feed address saved below</span></li>
          <li><span>{s.feed_enabled ? "✓" : "○"} Switch turned on</span></li>
          <li><span>{s.last_sync_at ? "✓" : "○"} First sync done</span><span className="muted">{s.last_sync_at ? showCentral(s.last_sync_at) : ""}</span></li>
        </ul>
        {s.last_sync_status && <p className="muted">Last sync: {s.last_sync_status}</p>}
        <div className="inline-actions">
          <form action={setFeed}><input type="hidden" name="on" value={s.feed_enabled ? "0" : "1"} />
            <button disabled={!s.feed_enabled && (!creds || !s.api_base_url)}>{s.feed_enabled ? "Turn feed off" : "Turn feed on"}</button></form>
          <form action={syncNow}><button disabled={!ready}>Sync now</button></form>
          {isStaging() && !!samples && <form action={removeSamples}><button className="link">Remove sample homes</button></form>}
        </div>
        {!creds && <p className="muted">The switch stays off until the feed login is in Vercel. Logins never go in this page or in chat.</p>}
      </article>

      <form action={saveMlsSettings} className="card">
        <h2>Feed and display settings</h2>
        <p className="muted">These control the credit line, disclaimer and brokerage name on every home clients see. Moving to your own brokerage later means changing them here.</p>
        <div className="grid2">
          <label>Feed provider<input name="provider_name" defaultValue={s.provider_name} /></label>
          <label>Feed address (RESO Web API)<input name="api_base_url" type="url" defaultValue={s.api_base_url ?? ""} placeholder="https://…/reso/odata" /></label>
          <label>Property resource<input name="property_resource" defaultValue={s.property_resource} /></label>
          <label>Media resource<input name="media_resource" defaultValue={s.media_resource} /></label>
          <label>Open house resource<input name="open_house_resource" defaultValue={s.open_house_resource} /></label>
          <label>MLS name<input name="mls_name" defaultValue={s.mls_name} /></label>
          <label>Your name<input name="agent_name" defaultValue={s.agent_name} /></label>
          <label>Your phone<input name="agent_phone" defaultValue={s.agent_phone} /></label>
          <label>Brokerage name<input name="brokerage_name" defaultValue={s.brokerage_name} /></label>
          <label>Brokerage phone<input name="brokerage_phone" defaultValue={s.brokerage_phone ?? ""} /></label>
        </div>
        <label>MLS disclaimer (paste the exact wording from the ValleyMLS IDX agreement)<textarea name="idx_disclaimer" rows={4} defaultValue={s.idx_disclaimer} /></label>
        <label className="check"><input type="checkbox" name="show_sold" defaultChecked={s.show_sold} /> Show recently sold homes to signed-in clients (only if the agreement allows sold data)</label>
        <button>Save settings</button>
      </form>
    </>
  );
}
