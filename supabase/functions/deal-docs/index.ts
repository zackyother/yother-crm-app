// deal-docs worker: finishes files sent from the CRM page and removes deleted ones.
// It is woken by the database (pg_net) with {"id": "<document id>"} and only acts on a row whose
// status asks for work ('processing' or 'deleting'), so a stray call can do nothing else.
import { createClient } from "npm:@supabase/supabase-js@2";

const BUCKET = "deal-documents";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function assemble(doc: { id: string; storage_path: string; content_type: string | null; size_bytes: number | null }) {
  const parts: Uint8Array[] = [];
  let total = 0;
  for (let seq = 0; ; seq++) {
    const { data, error } = await sb.from("deal_document_chunks").select("data").eq("document_id", doc.id).eq("seq", seq).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) break;
    const bytes = fromB64(data.data);
    parts.push(bytes);
    total += bytes.length;
  }
  if (!parts.length) throw new Error("No pieces found");
  if (doc.size_bytes != null && total !== Number(doc.size_bytes)) throw new Error(`Size mismatch: ${total} of ${doc.size_bytes} bytes`);
  const file = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { file.set(p, at); at += p.length; }
  const { error } = await sb.storage.from(BUCKET).upload(doc.storage_path, file, {
    contentType: doc.content_type || "application/octet-stream", upsert: true,
  });
  if (error) throw new Error(error.message);
  await sb.from("deal_documents").update({ status: "ready", error: null }).eq("id", doc.id).eq("status", "processing");
  await sb.from("deal_document_chunks").delete().eq("document_id", doc.id);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let id = "";
  try { id = String((await req.json())?.id ?? ""); } catch { /* bad body */ }
  if (!UUID.test(id)) return json({ error: "Bad id" }, 400);

  const { data: doc, error } = await sb.from("deal_documents")
    .select("id,storage_path,content_type,size_bytes,status").eq("id", id).maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!doc || !["processing", "deleting"].includes(doc.status)) return json({ ok: true, nothing: true });

  try {
    if (doc.status === "processing") {
      await assemble(doc);
    } else {
      const { error: rm } = await sb.storage.from(BUCKET).remove([doc.storage_path]);
      if (rm) throw new Error(rm.message);
      await sb.from("deal_documents").delete().eq("id", doc.id).eq("status", "deleting");
    }
    return json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // A failed join is marked failed (the CRM page can send it again). A failed delete keeps its
    // status and only records the error, so it doesn't wake this worker again in a loop.
    await sb.from("deal_documents").update(doc.status === "processing" ? { status: "failed", error: msg.slice(0, 300) } : { error: msg.slice(0, 300) }).eq("id", doc.id);
    return json({ error: msg }, 500);
  }
});
