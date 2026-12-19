import { byCategory, docSize } from "@/lib/documents";
import { showCentral } from "@/lib/time";
import { deleteDocument, setDocumentShared } from "./actions";
import { DocsUpload } from "./docs-upload";

export type DealDoc = {
  id: string; category: string; label: string; file_name: string; size_bytes: number | null;
  visible_to_client: boolean; status: string; uploaded_at: string; error: string | null;
};

// The deal's private folder: what clients on this deal see in their Documents tab.
export function DealDocuments({ dealId, docs, address, clients }: { dealId: string; docs: DealDoc[]; address: string; clients: string[] }) {
  const who = clients.length > 2 ? `${clients.slice(0, -1).join(", ")} and ${clients.at(-1)}` : clients.join(" and ");
  const list = docs.filter((d) => d.status !== "deleting").sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at));
  return (<>
    <h3>Documents <span className="muted">· {list.length ? `${list.length} in this deal's private folder` : "private folder, empty"}</span></h3>
    <ul className="rows">
      {byCategory(list).flatMap(([cat, items]) => items.map((d) => (
        <li key={d.id}>
          <span className="tag">{cat}</span>
          {d.status === "ready"
            ? <a href={`/api/documents/${d.id}`} target="_blank" rel="noopener noreferrer">{d.label}</a>
            : <span>{d.label} <span className="muted">({d.status === "failed" ? `upload failed${d.error ? `: ${d.error}` : ""}` : "still uploading"})</span></span>}
          <span className="muted">{d.file_name} · {docSize(d.size_bytes)} · {showCentral(d.uploaded_at)}</span>
          <form action={setDocumentShared} className="inline">
            <input type="hidden" name="id" value={d.id} /><input type="hidden" name="shared" value={String(!d.visible_to_client)} />
            {d.visible_to_client ? <b className="docs-shared">{who ? `Visible to ${who}` : "Shared (no client linked yet)"}</b> : <span className="muted">Only you</span>}
            <button className="link">{d.visible_to_client ? "Hide" : "Share"}</button>
          </form>
          <form action={deleteDocument}><input type="hidden" name="id" value={d.id} /><button className="link">Delete</button></form>
        </li>
      )))}
      <li><DocsUpload dealId={dealId} address={address} clients={who} /></li>
    </ul>
    <p className="muted">Files stay private. Clients open them after signing in, through a link that works for one minute. They keep access after the deal closes.</p>
  </>);
}
