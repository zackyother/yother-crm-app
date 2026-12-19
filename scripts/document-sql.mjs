// Turns a file into the SQL that files it in a deal's private folder, the same way the CRM page does:
// one row in deal_documents, the file in base64 pieces, then finish_document_upload(), which wakes the
// deal-docs worker to put the file in the private Storage bucket.
// Usage: node scripts/document-sql.mjs <file> --deal <deal uuid> --category Inspection --label "Home inspection report" [--hidden] [--piece 524288]
// Prints SQL to run with the Supabase connector's execute_sql (one statement block per line group).
// Only practical for small files from chat: every byte travels inside the SQL text.
import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { randomUUID } from "node:crypto";

const args = process.argv.slice(2);
const file = args[0];
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const deal = opt("deal");
const CATS = ["Contract", "Disclosures", "Inspection", "Appraisal", "Survey", "Closing", "Other"];
const category = opt("category", "Other");
if (!file || !/^[0-9a-f-]{36}$/i.test(deal ?? "") || !CATS.includes(category)) {
  console.error("Usage: node scripts/document-sql.mjs <file> --deal <uuid> --category " + CATS.join("|") + " --label <text> [--hidden]");
  process.exit(1);
}
const TYPES = { ".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".heic": "image/heic",
  ".webp": "image/webp", ".doc": "application/msword", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".txt": "text/plain" };
const bytes = readFileSync(file);
const name = basename(file).replace(/[^\w.\- ()]+/g, "_").slice(0, 120) || "document";
const type = TYPES[extname(name).toLowerCase()];
if (!type) { console.error("Not an allowed file type: " + extname(name)); process.exit(1); }
if (bytes.length > 25 * 1024 * 1024) { console.error("Over 25 MB"); process.exit(1); }
const piece = Number(opt("piece", 524288));
const id = randomUUID();
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const label = (opt("label") || name.replace(/\.[^.]+$/, "")).slice(0, 140);
const out = [];
out.push(`insert into public.deal_documents(id,deal_id,category,label,file_name,content_type,size_bytes,storage_path,visible_to_client,status) values (${q(id)},${q(deal)},${q(category)},${q(label)},${q(name)},${q(type)},${bytes.length},${q(`${deal}/${id}/${name}`)},${args.includes("--hidden") ? "false" : "true"},'uploading');`);
let n = 0;
for (let at = 0; at < bytes.length || n === 0; at += piece, n++) {
  out.push(`insert into public.deal_document_chunks(document_id,seq,data) values (${q(id)},${n},${q(bytes.subarray(at, at + piece).toString("base64"))});`);
}
out.push(`select public.finish_document_upload(${q(id)},${n},${bytes.length});`);
console.log(out.join("\n"));
