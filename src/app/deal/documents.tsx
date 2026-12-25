import { need, type supabaseServer } from "@/lib/supabase-server";
import { byCategory, docSize } from "@/lib/documents";
import { isSearchPlaceholder } from "./card-bits";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
type Doc = {
  id: string; deal_id: string; category: string; label: string; size_bytes: number | null; uploaded_at: string;
  deals: { address: string | null; status: string; kind: string } | null;
};

const when = (v: string) => new Date(v).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric" });

// Documents tab: every file Zack has shared from any of this client's deals, active or closed,
// broken out by home (Zack, Dec 22: "the files should be broken out based on the house they apply
// to"). Homes still in progress come first, the one the client was looking at on top, then
// closed homes. The database only returns files on their own deals that Zack marked as shared.
export async function Documents({ sb, first, onlyDeals }: { sb: SB; first?: string; onlyDeals?: string[] }) {
  // A client's own sign-in only gets shared files on their deals; "View as client" asks for the same.
  let q = sb.from("deal_documents")
    .select("id,deal_id,category,label,size_bytes,uploaded_at,deals(address,status,kind)")
    .eq("visible_to_client", true).eq("status", "ready");
  if (onlyDeals) q = q.in("deal_id", onlyDeals.length ? onlyDeals : ["00000000-0000-0000-0000-000000000000"]);
  const data = await need(q.order("uploaded_at", { ascending: false }));
  const docs = ((data ?? []) as unknown as Doc[]).filter((d) => d.deals?.status !== "cancelled");
  // Newest upload first within each home; homes ordered: the one picked, then active, then closed.
  const dealIds = [...new Set(docs.map((d) => d.deal_id))].sort((a, b) => {
    const rank = (id: string) => (id === first ? 0 : docs.find((d) => d.deal_id === id)?.deals?.status === "closed" ? 2 : 1);
    return rank(a) - rank(b);
  });

  if (!docs.length) {
    return (
      <section className="p-card c-empty-sm">
        <span className="c-empty-ic" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 6.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" /></svg>
        </span>
        <h2>No documents yet</h2>
        <p className="p-sub">Your contract, inspection, appraisal and closing papers will show up here as Zack adds them. They stay here after closing, so you can find them anytime.</p>
      </section>
    );
  }
  return (<>
    <section className="p-note">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ flex: "none", marginTop: 1 }}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
      <span>Only you and Zack can open these. Tap one to view or save it.</span>
    </section>
    {dealIds.map((dealId) => {
      const mine = docs.filter((d) => d.deal_id === dealId);
      const deal = mine[0].deals;
      return (
        <section key={dealId} className="p-card p-flush" aria-label={`Documents for ${deal?.address ?? "your home"}`}>
          <div className="dg-head">
            <span className="dg-ic" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>
            </span>
            <div>
              <span className="c-kicker">{deal?.status === "closed" ? (deal.kind === "sell" ? "Sold" : "Your home") : deal?.kind === "sell" ? "Selling" : "Buying"}</span>
              <h2>{deal?.kind === "buy" && deal.status !== "closed" && isSearchPlaceholder(deal.address ?? null) ? "Your next home" : (deal?.address ?? "Your home").split(",")[0]}</h2>
              <span className="p-sub">{[(deal?.address ?? "").split(",").slice(1).join(",").trim(), `${mine.length} ${mine.length === 1 ? "file" : "files"}`].filter(Boolean).join(" · ")}</span>
            </div>
          </div>
          {byCategory(mine).map(([cat, list]) => (
            <div key={cat}>
              <span className="p-label p-doc-cat">{cat}</span>
              {list.map((d) => (
                <a key={d.id} className="p-task p-link" href={`/api/documents/${d.id}`} target="_blank" rel="noopener noreferrer">
                  <span className={`p-doc-icon c-cat-${d.category.toLowerCase().replace(/\W+/g, "")}`} aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5" /></svg>
                  </span>
                  <span className="p-task-text"><span>{d.label}</span><span className="p-sub">Added {when(d.uploaded_at)}{d.size_bytes ? ` · ${docSize(d.size_bytes)}` : ""}</span></span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5B6672" strokeWidth="2" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
                </a>
              ))}
            </div>
          ))}
        </section>
      );
    })}
  </>);
}
