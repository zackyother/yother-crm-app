import { startDeal } from "./deals/side-actions";

// "Under contract · Open deal", or the button that starts the deal. A second deal for the same
// listing or home needs a second, deliberate tap.
export function ContractLine({ kind, id, status, dealId, dealOpen, canStart }: { kind: "listing" | "home"; id: string; status: string | null; dealId?: string; dealOpen?: boolean; canStart: boolean }) {
  const start = (force: boolean, text: string, cls = "") => (
    <form action={startDeal}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />{force && <input type="hidden" name="force" value="1" />}<button className={cls}>{text}</button></form>
  );
  if (dealId && dealOpen) {
    return (
      <div className="inline-actions contract">
        <span><b>Under contract</b></span>
        <a href={`/console/deals?open=${dealId}#deal-${dealId}`}>Open deal</a>
        <details><summary className="muted">Start a second deal</summary>
          <p className="muted">This {kind === "listing" ? "listing" : "home"} already has a deal under contract. Only start another if the first contract fell through and you&rsquo;re keeping it for the record.</p>
          {start(true, "Start a second deal", "link")}
        </details>
      </div>
    );
  }
  if (dealId && (status === "Sold" || status === "Bought")) return <p className="muted">Closed. <a href={`/console/deals?show=closed&open=${dealId}#deal-${dealId}`}>See the deal</a></p>;
  if (!canStart) return null;
  return <div className="inline-actions contract">{start(false, status === "Pending" || status === "Under contract" ? "Start its deal" : kind === "listing" ? "Mark under contract" : "Offer accepted")}<span className="muted">Starts the deal with {kind === "listing" ? "the sellers" : "this buyer and their household"} on it. Nothing is sent.</span></div>;
}
