import { byCategory, docSize } from "@/lib/documents";
import { showCentral } from "@/lib/time";
import { deleteDocument, setDocumentShared } from "./actions";
import { DocsUpload } from "./docs-upload";

const ext = (f: string) => (f.match(/\.([^.]+)$/)?.[1] ?? "").toUpperCase();
const norm = (t: string) => t.replace(/\.[^.]+$/, "").replace(/[_\s]+/g, " ").trim().toLowerCase();
const sameName = (d: { file_name: string; label: string }) => norm(d.file_name) === norm(d.label);

export type DealDoc = {
  id: string; category: string; label: string; file_name: string; size_bytes: number | null;
  visible_to_client: boolean; status: string; uploaded_at: string; error: string | null;
};

// The deal's private folder: what clients on this deal see in their Documents tab.
export function DealDocuments({ dealId, docs, address, clients }: { dealId: string; docs: DealDoc[]; address: string; clients: string[] }) {
  const who = clients.length > 2 ? `${clients.slice(0, -1).join(", ")} and ${clients.at(-1)}` : clients.join(" and ");
  const list = docs.filter((d) => d.status !== "deleting").sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at));
  return (<>
    <h3>Documents <span className="muted">· {list.length || "none yet"}</span></h3>
    <ul className="rows">
      {byCategory(list).flatMap(([cat, items]) => items.map((d) => (
        <li key={d.id} className="doc-row">
          <div className="doc-main">
            {d.status === "ready"
              ? <a className="doc-title" href={`/api/documents/${d.id}`} target="_blank" rel="noopener noreferrer">{d.label}</a>
              : <span className="doc-title">{d.label}</span>}
            <span className="doc-meta">
              {[cat, sameName(d) ? ext(d.file_name) : d.file_name, docSize(d.size_bytes), showCentral(d.uploaded_at)].filter(Boolean).join(" · ")}{" · "}
              {d.status !== "ready"
                ? <b className="docs-bad">{d.status === "failed" ? `Upload failed${d.error ? `: ${d.error}` : ""}` : "Still uploading"}</b>
                : d.visible_to_client ? <b className="docs-shared" title={who ? `Clients: ${who}` : undefined}>{who ? "Shared" : "Shared, no client yet"}</b> : <span>Only you</span>}
            </span>
          </div>
          <div className="doc-acts">
            <form action={setDocumentShared}>
              <input type="hidden" name="id" value={d.id} /><input type="hidden" name="shared" value={String(!d.visible_to_client)} />
              <button className="link">{d.visible_to_client ? "Hide" : "Share"}</button>
            </form>
            <form action={deleteDocument}><input type="hidden" name="id" value={d.id} /><button className="link">Delete</button></form>
          </div>
        </li>
      )))}
      <li><DocsUpload dealId={dealId} address={address} clients={who} /></li>
    </ul>
  </>);
}
