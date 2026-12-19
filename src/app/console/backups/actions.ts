"use server";
import { revalidatePath } from "next/cache";
import { requireAgent, supabaseAdmin } from "@/lib/supabase-server";
import { runBackup } from "@/lib/backup";
import { isStaging } from "@/lib/staging";

// "Back up now" on Console > Backups. Uses the server key on the live site; the test site has
// no server key, so it reads through Zack's own sign-in (same tables, same file).
export async function backUpNow(): Promise<{ ok: boolean; message: string }> {
  const { sb, agent } = await requireAgent();
  if (!agent) return { ok: false, message: "Only you can run a backup." };
  const db = process.env.SUPABASE_SERVICE_ROLE_KEY && !isStaging() ? supabaseAdmin() : sb;
  const r = await runBackup(db, "manual");
  revalidatePath("/console/backups");
  revalidatePath("/console");
  return r.ok
    ? { ok: true, message: `Backed up ${r.rows.toLocaleString()} rows.` }
    : { ok: false, message: r.error };
}
