import { requireAgent } from "@/lib/supabase-server";
import { backupEnv, backupReady, sizeLabel } from "@/lib/backup";
import { showCentral } from "@/lib/time";
import { BackUpNow } from "./back-up-now";

type Run = { id: string; started_at: string; finished_at: string | null; trigger: string; status: string; pathname: string | null; bytes: number | null; row_counts: Record<string, number> | null; error: string | null };

// Backups: a copy of the whole CRM every night, kept in a private store in Zack's Vercel
// account (apart from the database), with a download for each one.
export default async function BackupsPage() {
  const { sb } = await requireAgent();
  const { data } = await sb.from("backup_runs")
    .select("id, started_at, finished_at, trigger, status, pathname, bytes, row_counts, error")
    .order("started_at", { ascending: false }).limit(40);
  const runs = (data ?? []) as Run[];
  const last = runs.find((r) => r.status === "ok");
  const lastTry = runs[0];
  const ready = backupReady();
  const hours = last ? (Date.now() - new Date(last.started_at).getTime()) / 3600000 : Infinity;
  const fresh = hours < 30;
  const tone = !ready || !runs.length ? "warn" : lastTry?.status === "failed" || !fresh ? "bad" : "good";
  const total = (r?: Run) => Object.values(r?.row_counts ?? {}).reduce((a, b) => a + b, 0);
  const tables = (r?: Run) => Object.keys(r?.row_counts ?? {}).length;
  const contacts = last?.row_counts?.contacts;

  return (
    <>
      <h1>Backups</h1>
      <div className={`bk-hero ${tone}`}>
        <span className="bk-dot" aria-hidden="true" />
        <div className="bk-main">
          <b>{!ready ? "Backups aren't switched on yet"
            : !last ? "No backup yet"
            : lastTry?.status === "failed" ? "The last backup didn't work"
            : fresh ? "Your CRM is backed up" : "The last backup is more than a day old"}</b>
          <span className="muted">
            {!ready ? "The private backup storage isn't connected to this site."
              : last ? `Last copy ${showCentral(last.started_at)}${contacts != null ? ` · ${contacts.toLocaleString()} contacts` : ""} · ${total(last).toLocaleString()} rows in ${tables(last)} tables · ${sizeLabel(last.bytes)}`
              : backupEnv() === "live" ? "The first one runs tonight at 3:10 AM, or tap Back up now." : "The test site only backs up when you tap Back up now."}
          </span>
          {lastTry?.status === "failed" && lastTry.error && <span className="err bk-why">{lastTry.error}</span>}
        </div>
        <BackUpNow disabled={!ready} />
      </div>

      <div className="bk-facts">
        <div><b>Every night</b><span>3:10 AM, by itself</span></div>
        <div><b>Kept apart</b><span>Private storage in your Vercel account, not in the database</span></div>
        <div><b>35 days</b><span>of nightly copies, then one a month for a year</span></div>
      </div>

      <h2>Recent backups</h2>
      {!runs.length && <p className="muted">None yet.</p>}
      {!!runs.length && (
        <ul className="rows bk-list">
          {runs.map((r) => (
            <li key={r.id}>
              <span className="bk-when">
                <b>{showCentral(r.started_at)}</b>
                <span className="muted">{r.trigger === "manual" ? "You started it" : "Nightly"}{r.status === "ok" ? ` · ${total(r).toLocaleString()} rows` : ""}</span>
              </span>
              {r.status === "ok" && <span className="tag">{sizeLabel(r.bytes)}</span>}
              {r.status === "failed" && <span className="tag tag-warn" title={r.error ?? ""}>Didn&rsquo;t work</span>}
              {r.status === "running" && <span className="tag">Running</span>}
              {r.status === "ok" && r.pathname
                ? <a className="bk-dl" href={`/api/backups/download?path=${encodeURIComponent(r.pathname)}`}>Download</a>
                : <span className="bk-dl" />}
            </li>
          ))}
        </ul>
      )}
      <p className="muted small">
        Each file holds every table in the CRM: contacts, deals, steps, offers, texts, documents&rsquo; details and the rest.
        It leaves out the document files themselves (they also sit in Dotloop and the vault inbox) and the vault inbox&rsquo;s
        Google sign-in. {backupEnv() === "staging" ? "This is the test site, so these are copies of the sample data. " : ""}
        To bring a backup back, see &ldquo;If something breaks&rdquo; in the plain-English guide (README-GUIDE.md).
      </p>
    </>
  );
}
