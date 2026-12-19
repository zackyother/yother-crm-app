import { gzipSync } from "node:zlib";
import { del, list, put } from "@vercel/blob";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isStaging } from "./staging";

// Nightly backup: every table copied into one compressed file in a PRIVATE Vercel Blob store
// in Zack's Vercel account. That store is separate from the database, so if the database is
// lost, paused or damaged, the file can rebuild it (see README-GUIDE.md, "Restoring").
//
// File: backups/<live|staging|preview>/<YYYY-MM>/yother-crm-<YYYY-MM-DD>-<HHMM>Z.json.gz
// Inside: { format, made_at, database, row_counts, tables: { contacts: [...], ... } }
// Left out on purpose: upload pieces in progress, and the vault inbox's Google sign-in.

const PAGE = 1000;
const KEEP_DAYS = 35;      // every backup from the last 35 days
const KEEP_MONTHS = 13;    // after that, the first backup of each month for 13 months

export function backupReady(): boolean {
  return !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

export function backupEnv(): "live" | "staging" | "preview" {
  if (isStaging()) return "staging";
  return process.env.VERCEL_ENV === "production" ? "live" : "preview";
}

export function backupPrefix(): string {
  return `backups/${backupEnv()}/`;
}

type Result = { ok: true; pathname: string; bytes: number; rows: number; row_counts: Record<string, number> }
  | { ok: false; error: string };

export async function runBackup(db: SupabaseClient, trigger: "nightly" | "manual"): Promise<Result> {
  if (!backupReady()) return { ok: false, error: "The backup storage isn't connected to this site yet." };

  const { data: run } = await db.from("backup_runs").insert({ trigger }).select("id").single();
  const finish = async (patch: Record<string, unknown>) => {
    if (run?.id) await db.from("backup_runs").update({ finished_at: new Date().toISOString(), ...patch }).eq("id", run.id);
  };

  try {
    const { data: list0, error: e0 } = await db.rpc("backup_tables");
    if (e0) throw new Error(`Couldn't list the tables: ${e0.message}`);
    const tables: Record<string, unknown[]> = {};
    const row_counts: Record<string, number> = {};
    for (const t of (list0 ?? []) as { name: string; row_count: number }[]) {
      const rows: unknown[] = [];
      for (let offset = 0; offset < Math.max(Number(t.row_count), 1) + PAGE; offset += PAGE) {
        const { data, error } = await db.rpc("backup_rows", { p_table: t.name, p_offset: offset, p_limit: PAGE });
        if (error) throw new Error(`Couldn't read ${t.name}: ${error.message}`);
        const page = (data ?? []) as unknown[];
        rows.push(...page);
        if (page.length < PAGE) break;
      }
      tables[t.name] = rows;
      row_counts[t.name] = rows.length;
    }

    const now = new Date();
    const stamp = now.toISOString().slice(0, 16).replace("T", "-").replace(":", "");
    const pathname = `${backupPrefix()}${now.toISOString().slice(0, 7)}/yother-crm-${stamp}Z.json.gz`;
    const body = gzipSync(Buffer.from(JSON.stringify({
      format: "yother-crm-backup/1",
      made_at: now.toISOString(),
      database: (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/^https:\/\//, "").split(".")[0],
      note: "Every table in the CRM database. Left out: upload pieces in progress and the vault inbox's Google sign-in. Restore steps: README-GUIDE.md in the yother-crm-app repository.",
      row_counts,
      tables,
    })));
    await put(pathname, body, {
      access: "private",
      contentType: "application/gzip",
      addRandomSuffix: false,
      allowOverwrite: true,
    });

    const rows = Object.values(row_counts).reduce((a, b) => a + b, 0);
    await finish({ status: "ok", pathname, bytes: body.length, row_counts });
    await prune().catch(() => undefined);   // a failed clean-up never fails the backup
    return { ok: true, pathname, bytes: body.length, rows, row_counts };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await finish({ status: "failed", error: error.slice(0, 500) });
    return { ok: false, error };
  }
}

// Keeps the last 35 days, plus the first backup of each month for 13 months. Only touches
// this site's own folder (live never removes staging's files or the other way round).
async function prune() {
  const all: { pathname: string; url: string; uploadedAt: Date }[] = [];
  let cursor: string | undefined;
  do {
    const r = await list({ prefix: backupPrefix(), cursor, limit: 1000 });
    all.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);

  const now = Date.now();
  const firstOfMonth = new Map<string, string>();
  for (const b of [...all].sort((a, b) => a.pathname.localeCompare(b.pathname))) {
    const month = b.pathname.slice(backupPrefix().length, backupPrefix().length + 7);
    if (!firstOfMonth.has(month)) firstOfMonth.set(month, b.pathname);
  }
  const gone = all.filter((b) => {
    const age = (now - new Date(b.uploadedAt).getTime()) / 86400000;
    if (age <= KEEP_DAYS) return false;
    const keptMonthly = [...firstOfMonth.values()].includes(b.pathname) && age <= KEEP_MONTHS * 31;
    return !keptMonthly;
  });
  if (gone.length) await del(gone.map((b) => b.url));
}

export function sizeLabel(bytes: number | null | undefined): string {
  if (!bytes) return "–";
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
