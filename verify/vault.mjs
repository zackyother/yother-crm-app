// The vault inbox from end to end: a pretend Gmail, the site's own filing code, the database with its
// access rules, and Zack's buttons on Today. Pictures land in verify/out.
import { registerHooks } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import chromiumBin from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import { createClient } from "../node_modules/@supabase/supabase-js/dist/index.mjs";
import { as, openDb } from "./db.mjs";
import { SERVICE } from "./supabase.mjs";

const src = new URL("../src/", import.meta.url);
const ANN = { id: null }, HOME = "7 Cotton Test Court, Huntsville, AL, USA";
const PDF = Buffer.from("%PDF-1.7\nhello").toString("base64url");
const AUTH = "mx.google.com; dkim=pass header.i=@email.dotloop.com header.s=s; dmarc=pass (p=REJECT) header.from=dotloop.com";

export async function vault({ base, db, supabase, out }) {
  const res = []; const check = (name, ok, detail = "") => res.push({ name: `vault: ${name}`, ok: !!ok, detail: ok ? "" : String(detail) });
  registerHooks({ resolve: (spec, ctx, next) => next(spec.startsWith("@/") ? pathToFileURL(new URL(spec.slice(2) + ".ts", src).pathname).href : spec, ctx) });
  process.env.GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_SECRET = "x";
  const { runVaultCheck } = await import("../src/lib/vault-mail.ts");
  const sb = createClient(supabase.url, SERVICE, { auth: { persistSession: false } });
  const mails = [];
  const share = (id, loop, files, address = HOME) => mails.push({ id, loop, files, subject: `Please review ${files.length} documents for ${address}` });
  const real = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    const u = new URL(url.url ?? url); if (!u.hostname.endsWith("googleapis.com")) return real(url, o);
    const ok = (j) => new Response(JSON.stringify(j));
    if (u.hostname.startsWith("oauth2")) return ok({ access_token: "t" });
    const [, , id, , att] = u.pathname.replace("/gmail/v1/users/me", "").split("/");
    if (!id) return ok({ messages: /dotloop/.test(u.search) ? mails.map((m) => ({ id: m.id })) : [] });
    if (att) return ok({ data: PDF, size: 14 });
    const m = mails.find((x) => x.id === id);
    const html = `<a href="https://www.dotloop.com/m/invitation/loop?code=a&viewId=1&id=${m.loop}&x=1">x</a>`;
    return ok({ internalDate: String(Date.now()), payload: { headers: [["Authentication-Results", AUTH], ["From", '"Zack Yother (via dotloop)" <hit-reply@dotloop.com>'], ["To", "yotherrealtyvault@gmail.com"], ["Subject", m.subject]].map(([name, value]) => ({ name, value })),
      parts: [{ mimeType: "text/html", body: { data: Buffer.from(html).toString("base64url") } }, ...m.files.map((filename, i) => ({ filename, mimeType: "application/pdf", body: { attachmentId: String(i), size: 14 } }))] } });
  };
  const annSees = async () => (await as(db, { id: ANN.id, role: "authenticated" }, (tx) => tx.query("select label from deal_documents order by label"))).rows.map((r) => r.label);
  try {
    ANN.id = (await db.query("select id from profiles where contact_id = '10000000-0000-4000-8000-00000000000a'")).rows[0].id;
    await db.query("update vault_mail_settings set refresh_token = 'r'");
    const before = await annSees();
    share("m1", 111, ["Seller's Disclosure.pdf", "Addendum with the survey of the property at 7 Cotton Test Court Huntsville.pdf"]);
    let run = await runVaultCheck(sb);
    check("papers from a new Dotloop deal wait", run.filed === 0 && run.waiting === 2, JSON.stringify(run));
    check("the client sees nothing new while they wait", String(await annSees()) === String(before), await annSees());

    const browser = await chromium.launch({ executablePath: await chromiumBin.executablePath(), args: chromiumBin.args, headless: true });
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await page.goto(`${base}/login`); await page.getByRole("button", { name: /open my crm/i }).click(); await page.waitForURL(/console/);
    const shots = async (name, at) => { for (const [s, w, h] of [["phone", 390, 844], ["web", 1280, 800]]) { await page.setViewportSize({ width: w, height: h }); if (at) await page.locator(at).first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.screenshot({ path: join(out, `vault-${name}-${s}.png`) });
      check(`${name}, ${s}: nothing runs off the side`, await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)); } };
    const tap = async (name) => { await page.getByRole("button", { name, exact: typeof name === "string" }).first().click(); await page.waitForLoadState("networkidle"); await page.reload(); };
    await shots("asking");
    check("Today names the deal they'd go to", await page.getByText("7 Cotton Test Ct").first().isVisible());
    await tap(/yes, i shared them/i);
    run = await runVaultCheck(sb);
    check("after his yes they file and the client sees them", run.waiting === 0 && (await annSees()).length === before.length + 2, JSON.stringify(run));
    share("m2", 111, ["Repair Addendum.pdf"]); run = await runVaultCheck(sb);
    check("the next paper from that deal needs no yes", run.filed > 0 && run.waiting === 0, JSON.stringify(run));
    // Zack has the buyer (Ben) and the seller (Ann) at this home, and this paper's name doesn't say whose it is.
    const had = await annSees(), bens = async () => (await db.query("select label from deal_documents where deal_id = '20000000-0000-4000-8000-00000000000b'")).rows.map((r) => r.label);
    share("m2b", 111, ["Appraisal Report.pdf"]); run = await runVaultCheck(sb);
    check("a paper that could be either side's waits", run.filed === 0 && run.waiting === 1, JSON.stringify(run));
    await page.reload(); await shots("whose-paper", ".side-pick");
    await tap("Buyer"); check("Today shows the side he picked", await page.locator('.side-pick [aria-pressed="true"]').innerText() === "Buyer");
    run = await runVaultCheck(sb);
    check("then it files to that side only", run.filed === 1 && (await bens()).includes("Appraisal Report") && String(await annSees()) === String(had), JSON.stringify(run));
    share("m3", 222, ["Wire Instructions.pdf"]); run = await runVaultCheck(sb);
    check("a stranger's Dotloop deal for the same home waits", run.filed === 0 && run.waiting === 1, JSON.stringify(run));
    await page.reload(); await shots("look-twice");
    check("and Today warns it's a different deal", await page.getByText(/look twice/i).isVisible());
    await tap(/not mine/i); run = await runVaultCheck(sb);
    check("after his no it never files", run.filed === 0 && !(await annSees()).some((l) => /wire/i.test(l)), JSON.stringify(run));
    await shots("answered");
    await page.locator(".dl-no").filter({ hasText: "yours" }).getByRole("button", { name: /undo/i }).click(); await page.waitForLoadState("networkidle"); await page.reload();
    check("undo asks again", await page.getByRole("button", { name: /yes, i shared it/i }).isVisible());
    await browser.close();
  } finally { globalThis.fetch = real; }
  return res;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { startSupabase } = await import("./supabase.mjs");
  const { mkdirSync } = await import("node:fs");
  const out = new URL("./out", import.meta.url).pathname; mkdirSync(out, { recursive: true });
  const db = await openDb(), supabase = await startSupabase(db);
  const r = await vault({ base: process.env.BASE ?? "http://127.0.0.1:3111", db, supabase, out }).catch((e) => [{ name: "vault run", ok: false, detail: e.stack }]);
  for (const x of r) console.log(x.ok ? "ok  " : "FAIL", x.name, x.detail);
  console.log("gaps", [...(supabase.gaps ?? [])]);
  process.exit(r.every((x) => x.ok) ? 0 : 1);
}
