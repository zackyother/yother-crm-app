// The whole check, start to finish: node verify/run.mjs   (or: cd verify && npm run verify)
//   --quick     phone size only, no speed pass
//   --no-build  use the build that's already there
// It builds the portal, starts it against a pretend Supabase in memory, signs in as made-up people and
// tries every screen, every database table and the vault inbox. Nothing real is read or changed.
import { spawn, spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdirSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { client } from "./client.mjs";
import { openDb } from "./db.mjs";
import { isolation, selfTest } from "./isolation.mjs";
import { rules } from "./rules.mjs";
import { SERVICE, startSupabase } from "./supabase.mjs";
import { server } from "./server.mjs";
import { vault } from "./vault.mjs";
import { here as readyHere, ready } from "./ready.mjs";
import { OUT, SCREENS, walk } from "./walk.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)), flags = process.argv.slice(2);
const has = (f) => flags.includes(f), quick = has("--quick"), PORT = Number(process.env.VERIFY_PORT ?? 3111), DB_PORT = PORT + 50000;
mkdirSync(OUT, { recursive: true });
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DB_PORT}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: SERVICE, NEXT_PUBLIC_STAGING: "1", STAGING_OWNER_PASSWORD: "owner-pass", STAGING_CLIENT_PASSWORD: "client-pass", CRON_SECRET: "verify-cron", TWILIO_AUTH_TOKEN: "verify-only", APP_URL: `http://127.0.0.1:${PORT}` };
const all = []; let sizes = [];
const add = (part, list) => { const bad = list.filter((c) => !c.ok); all.push({ part, total: list.length, bad }); console.log(`${bad.length ? "FAIL" : "ok  "} ${part}: ${list.length - bad.length} of ${list.length}`); for (const b of bad) console.log(`       ${b.name}${b.detail ? `\n         ${b.detail}` : ""}`); };
// A text the way Twilio posts it, signed with the made-up token above: the whole path, not just the database rule.
async function textsIn(base, db) {
  const text = async (Body, sid, signed = true) => {
    const url = `${base}/api/twilio/inbound`, form = { Body, From: "+12565550113", MessageSid: sid };
    const sig = createHmac("sha1", env.TWILIO_AUTH_TOKEN).update(url + Object.keys(form).sort().map((k) => k + form[k]).join("")).digest("base64");
    return (await fetch(url, { method: "POST", headers: { "x-twilio-signature": signed ? sig : "made-up" }, body: new URLSearchParams(form) })).status;
  };
  const ben = async () => (await db.query("select sms_opted_out_at is not null out, (select count(*)::int from messages m where m.contact_id = c.id and twilio_sid like 'SM-v%') n from contacts c where name = 'Sample: Ben Birch'")).rows[0];
  const out = [], check = (name, ok, detail) => out.push({ name, ok, detail: ok ? "" : JSON.stringify(detail) });
  let a = await text("STOP", "SM-v0", false), b = await ben(); check("a text that isn't really from Twilio is turned away", a === 403 && !b.out && !b.n, [a, b]);
  a = await text("Stop.", "SM-v1"); b = await ben(); check("STOP opts them out and is filed under them", a === 200 && b.out && b.n === 1, [a, b]);
  a = await text("yes", "SM-v2"); b = await ben(); check("YES opts them back in", a === 200 && !b.out && b.n === 2, [a, b]);
  return out;
}
const cmd = (name, c, args) => { const r = spawnSync(c, args, { cwd: root, env, encoding: "utf8", maxBuffer: 5e7 }); if (name === "build") sizes = r.stdout.split("\n").filter((l) => /^[├└┌+].*kB/.test(l)).map((l) => l.replace(/^[├└┌+]\s*/, "").trim().split(/\s{2,}/)).map((c) => ({ page: c[0].replace(/^[ƒ○●]\s*/, ""), kB: parseFloat(c.at(-1)) })); return { name, ok: r.status === 0, detail: r.status === 0 ? "" : `${r.stdout}\n${r.stderr}`.split("\n").filter((l) => /error|fail|assert|✖/i.test(l)).slice(0, 8).join("\n         ") }; };

add("Rules and types", [cmd("code rules (eslint)", "npx", ["eslint"]), ...(has("--no-build") ? [] : [cmd("build", "npx", ["next", "build"])]), cmd("types (tsc)", "npx", ["tsc", "--noEmit"])]);
add("Small checks", readdirSync(join(root, "scripts")).filter((f) => /^check-.*\.mjs$/.test(f)).map((f) => cmd(f, "node", [`scripts/${f}`])));

// Every page folder has to be on the walk's list, so a new screen can't be forgotten.
const pages = readdirSync(join(root, "src/app"), { recursive: true }).map(String).filter((f) => /(^|\/)page\.tsx$/.test(f)).map((f) => "/" + f.replace(/\/?page\.tsx$/, ""));
const paths = SCREENS.map((s) => s.split("?")[0]);
add("Every screen is on the list", pages.map((p) => ({ name: `${p} isn't on the list in verify/walk.mjs`, ok: paths.some((x) => new RegExp(`^${p.replace(/\[[^\]]+\]/g, "[^/]+")}$`).test(x)) })));

const db = await openDb();
add("Who can see and change what", await isolation(db));
add("Rules the database keeps", await rules(db));
add("The check itself notices a hole", await selfTest());

if (existsSync(join(root, ".next/BUILD_ID"))) {
  const fresh = await openDb(), supabase = await startSupabase(fresh, { port: DB_PORT });
  const app = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; for (const s of [app.stdout, app.stderr]) s.on("data", (d) => (log += d));
  const base = `http://127.0.0.1:${PORT}`;
  try {
    if (await fetch(base).then(() => true, () => false)) throw new Error(`something else is already running on ${PORT}; set VERIFY_PORT to another number`);
    for (let i = 0; ; i++) { if (await fetch(`${base}/privacy`).then((r) => r.ok, () => false)) break; if (i > 60) throw new Error(`the app didn't start: ${log.slice(-500)}`); await new Promise((r) => setTimeout(r, 500)); }
    const w = await walk({ base, supabase, quick });
    add("Every screen, phone and computer", w.checks);
    add("Vault inbox, start to finish", await vault({ base, db: fresh, supabase, out: OUT }));
    add("Zack's side, long lists and the jobs behind it", await server({ base, db: fresh, out: OUT }));
    add("Texts coming in", await textsIn(base, fresh));
    add("The pretend database understood everything", [{ name: "gaps in verify/supabase.mjs", ok: ![...supabase.gaps].filter((g) => g !== "table reply_drafts").length, detail: [...supabase.gaps].join("; ") }]);
    const errs = log.split("\n").filter((l) => /⨯|Error:|unhandled/i.test(l) && !/ENOTFOUND|EAI_AGAIN|fetch failed|ECONN|403/.test(l));
    add("The site's own log is clean", [{ name: "errors while the pages were open", ok: !errs.length, detail: [...new Set(errs)].slice(0, 10).join("\n         ") }]);
    // Last, because it breaks reads on purpose and changes the made-up rows (the speed pass gets fresh ones).
    add("What a client would notice", await client({ base, db: fresh, supabase, out: OUT }));
    await supabase.close();
    if (readyHere) {
      const clean = await openDb(), again = await startSupabase(clean, { port: DB_PORT });
      add("Getting a home ready, start to finish", await ready({ base, db: clean, out: OUT })); await again.close();
    }
    if (!quick) {
      // One page at a time, with the wait a real database has, so the numbers mean something.
      const slow = await startSupabase(await openDb(), { port: DB_PORT, delay: 25 });
      const t = (await walk({ base, supabase: slow, quick: true, workers: 1 })).times;
      writeFileSync(join(OUT, "speed.json"), JSON.stringify(t, null, 1));
      console.log("\nSlowest pages (25 ms per database question, opened one at a time):");
      for (const x of t.sort((a, b) => b.ms - a.ms).slice(0, 12)) console.log(`  ${String(x.ms).padStart(5)} ms  ${String(x.calls).padStart(3)} questions  ${String(x.steps).padStart(2)} waits in a row  ${x.who} ${x.path}`);
      if (sizes.length) console.log(`Heaviest pages (code a phone downloads): ${sizes.sort((a, b) => b.kB - a.kB).slice(0, 8).map((x) => `${x.page} ${x.kB} kB`).join(", ")}`);
      await slow.close();
    }
  } catch (e) { add("The run itself", [{ name: "stopped early", ok: false, detail: e.stack }]); } finally { app.kill(); }
}
const bad = all.reduce((n, p) => n + p.bad.length, 0), total = all.reduce((n, p) => n + p.total, 0);
writeFileSync(join(OUT, "result.json"), JSON.stringify(all, null, 1));
console.log(`\n${bad ? `${bad} of ${total} checks failed.` : `All ${total} checks passed.`} Pictures: verify/out`);
process.exit(bad ? 1 : 0);
