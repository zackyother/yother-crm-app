"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { DOC_ACCEPT, DOC_BUCKET, DOC_CATEGORIES, DOC_MAX_BYTES, docType, safeFileName } from "@/lib/documents";

// Upload straight from the browser into the private bucket with Zack's own sign-in
// (the bucket's rules let only the agent write), then mark the row ready.
export function DocsUpload({ dealId, address, clients }: { dealId: string; address: string; clients: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<string>("Contract");
  const [label, setLabel] = useState("");
  const [shared, setShared] = useState(true);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload() {
    const file = fileRef.current?.files?.[0];
    if (!file) { setMsg("Pick a file first."); return; }
    const type = file.type || docType(file.name);
    if (!type || !docType(file.name)) { setMsg("Use a PDF, picture, Word, Excel or text file."); return; }
    if (file.size > DOC_MAX_BYTES) { setMsg("That file is over 25 MB."); return; }
    setBusy(true); setMsg("Uploading…");
    const sb = supabaseBrowser();
    const id = crypto.randomUUID();
    const name = safeFileName(file.name);
    const path = `${dealId}/${id}/${name}`;
    const row = {
      id, deal_id: dealId, category, label: (label.trim() || name.replace(/\.[^.]+$/, "")).slice(0, 140), file_name: name,
      content_type: type, size_bytes: file.size, storage_path: path, visible_to_client: shared, status: "uploading",
    };
    const ins = await sb.from("deal_documents").insert(row);
    if (ins.error) { setMsg(`Could not save: ${ins.error.message}`); setBusy(false); return; }
    const up = await sb.storage.from(DOC_BUCKET).upload(path, file, { contentType: type, upsert: false });
    if (up.error) {
      await sb.from("deal_documents").delete().eq("id", id);
      setMsg(`Could not upload: ${up.error.message}`); setBusy(false); return;
    }
    await sb.from("deal_documents").update({ status: "ready" }).eq("id", id);
    setMsg(shared && clients ? `Added. ${clients} can open it in their client hub.` : "Added. Only you can see it until you share it.");
    setLabel(""); if (fileRef.current) fileRef.current.value = "";
    setBusy(false); router.refresh();
  }

  return (
    <div className="docs-up">
      <input ref={fileRef} type="file" accept={DOC_ACCEPT} aria-label="File" />
      <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Kind of document">
        {DOC_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
      </select>
      <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Name clients see, like Home inspection report" aria-label="Name" />
      <label className="check"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} /> Share with the clients on this deal</label>
      <p className="docs-dest">
        Saving to the private folder for <b>{address}</b>.{" "}
        {!shared ? "Only you will see it. You can share it later." : clients ? <><b>{clients}</b> will be able to open it in their client hub.</> : "No client is linked to this deal yet, so only you will see it for now."}
      </p>
      <p className="docs-pii">Don&rsquo;t upload anything with Social Security, bank, card or ID numbers on it.</p>
      <button type="button" onClick={upload} disabled={busy}>{shared && clients ? `Save and share with ${clients}` : "Save to folder (only you)"}</button>
      {msg && <span className="muted" role="status">{msg}</span>}
    </div>
  );
}
