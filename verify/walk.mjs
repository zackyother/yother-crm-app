// Opens the real portal in a real browser, at phone and computer size, signed in as different made-up
// people, and looks at every screen the way a picky client would. Pictures land in verify/out.
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import chromiumBin from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import { leaks, PEOPLE } from "./isolation.mjs";
import { CODE } from "./supabase.mjs";

export const OUT = join(dirname(fileURLToPath(import.meta.url)), "out");
const SIZES = { phone: { width: 390, height: 844 }, web: { width: 1280, height: 800 } };
const D = (x) => `20000000-0000-4000-8000-0000000000${x}`;
const DOC = (x) => `30000000-0000-4000-8000-0000000000${x}`;

// Every screen, by who opens it. Add new screens here; the run fails if a page folder isn't covered.
const CLIENT = {
  Ann: ["/deal", "/deal?tab=offers", "/deal?tab=showings", "/deal?tab=docs", "/deal?tab=activity", "/deal?tab=activity&show=doc", "/deal?tab=market", "/deal?tab=vendors", `/deal/questionnaire?deal=${D("0a")}`, `/deal/description?deal=${D("0a")}`, `/deal/approve?deal=${D("0a")}`, "/homes", "/homes/SAMPLE-1002", "/homes/SAMPLE-WITHHELD", "/answers"],
  Al: [`/deal?deal=${D("0e")}`, `/deal/price?deal=${D("0e")}`, `/deal/description?deal=${D("0e")}`, `/deal/approve?deal=${D("0e")}`,   // a sale that isn't listed yet
    `/deal?deal=${D("0f")}`, `/deal?tab=sold&deal=${D("0f")}`],   // and one that closed last week
  Ben: ["/deal", "/deal?tab=docs", "/deal?tab=tours", "/deal?tab=offers", "/deal?tab=activity", "/deal?tab=vendors", "/homes", "/homes/snap", "/homes/compare"],
  Cam: ["/deal", "/deal?tab=activity", `/deal?deal=${D("c2")}`, `/deal?tab=tours&deal=${D("c2")}`, `/deal?tab=offers&deal=${D("c2")}`, `/deal?tab=loan&deal=${D("c2")}`, `/deal/questionnaire?deal=${D("c2")}`],
  Dee: ["/deal", "/deal?tab=market", "/homes", "/answers", "/welcome"],
};
const AGENT = ["/console", "/console/activity", "/console/assistant", "/console/backups", "/console/buyers", "/console/contacts", "/console/contacts?q=ann", "/console/deals", `/console/deals?open=${D("0a")}`, "/console/listings", "/console/market", "/console/messages", "/console/mls", "/console/reports", "/console/vendors", "/deal?as=10000000-0000-4000-8000-00000000000a", "/homes"];
const VISITOR = ["/", "/login", "/text-signup", "/privacy", "/terms", "/join/tok-ann-0123456789abcdefgh", "/join/not-a-real-link-0123456789", "/dev/messages", "/no-such-page"];
// The live code has fewer screens than the test site: a screen that isn't built here is left out.
const built = readdirSync(fileURLToPath(new URL("../src/app", import.meta.url)), { recursive: true }).map(String).filter((f) => /(^|\/)page\.tsx$/.test(f)).map((f) => new RegExp(`^/${f.replace(/\/?page\.tsx$/, "").replace(/\[[^\]]+\]/g, "[^/]+")}$`));
const own = (p) => !/^\/homes\/(snap|compare)$/.test(p) || existsSync(new URL(`../src/app${p}`, import.meta.url));   // would open as a home called "snap"
const here = (list) => { for (let i = list.length - 1; i >= 0; i--) if (list[i] !== "/no-such-page" && !(own(list[i]) && built.some((r) => r.test(list[i].split("?")[0])))) list.splice(i, 1); };
[...Object.values(CLIENT), AGENT, VISITOR].forEach(here);
export const SCREENS = [...Object.values(CLIENT).flat(), ...AGENT, ...VISITOR];

// Noise that comes from having no internet here (sample photos, map tiles, headlines), not from the app.
const OUTSIDE = /images\.unsplash\.com|tile\.openstreetmap|ERR_(FAILED|NAME_NOT_RESOLVED|INTERNET_DISCONNECTED|CONNECTION|TUNNEL|CERT|BLOCKED)/i;

export async function walk({ base, supabase, quick = false, workers = 3 }) {
  mkdirSync(OUT, { recursive: true });
  const out = [], times = [];
  const check = (name, ok, detail = "") => out.push({ name, ok: !!ok, detail: ok ? "" : String(detail).slice(0, 500) });
  const browser = await chromium.launch({ executablePath: await chromiumBin.executablePath(), args: chromiumBin.args, headless: true });

  const person = async (size) => {
    const ctx = await browser.newContext({ viewport: SIZES[size], isMobile: size === "phone", hasTouch: size === "phone", deviceScaleFactor: 1, reducedMotion: "reduce", geolocation: { latitude: 34.73, longitude: -86.58 } });
    // Nothing may leave this computer.
    await ctx.route((u) => !["127.0.0.1", "localhost"].includes(u.hostname), (r) => r.abort());
    return ctx;
  };
  // The same two buttons Zack uses on the test site, and the real code-by-email sign-in for everyone else.
  const signIn = async (ctx, name) => {
    const page = await ctx.newPage(); await page.goto(`${base}/login`);
    if (name === "Zack" || name === "Ann") await page.getByRole("button", { name: name === "Zack" ? /open my crm/i : /view as a client/i }).click();
    else {
      await page.getByRole("tab", { name: "Email" }).click();
      await page.locator('input[type="email"]').first().fill(`${name.toLowerCase()}@verify.invalid`);
      await page.getByRole("button", { name: "Email me a code" }).click();
      await page.locator('input[autocomplete="one-time-code"]').fill(CODE);
      await page.keyboard.press("Enter").catch(() => undefined);
    }
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
    await page.close();
  };

  const look = async (ctx, who, size, path, may) => {
    const page = await ctx.newPage(); const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !OUTSIDE.test(m.text()) && !(path === "/no-such-page" && /404/.test(m.text()))) errors.push(m.text()); });
    const label = `${who}, ${size}, ${path}`; const from = supabase.log.length, t = Date.now();
    const res = await page.goto(base + path, { waitUntil: "load", timeout: 30000 }).catch((e) => ({ failed: e.message }));
    const ms = Date.now() - t;
    await page.waitForTimeout(250);
    const status = res?.failed ? 0 : res.status();
    check(`${label}: opens`, path === "/no-such-page" ? status === 404 : status === 200, res?.failed ?? `answered ${status}`);
    const calls = supabase.log.slice(from);
    const refused = calls.filter((c) => c.status >= 400 && !(c.path.includes("reply_drafts") && !supabase.has("reply_drafts")));   // Messages copes without that table
    check(`${label}: every database question gets an answer`, !refused.length, refused.map((c) => `${c.method} ${c.path} ${c.status} ${c.error}`).join("; "));
    check(`${label}: no errors in the browser`, !errors.length, errors.join(" | "));
    const v = await page.evaluate(() => {
      const w = document.documentElement.clientWidth, name = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(" ")[0]} "${(e.textContent ?? "").trim().slice(0, 30)}"`;
      const seen = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.visibility !== "hidden" && s.display !== "none" && r.width > 1 && r.height > 1; };
      const scrolls = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return true; return false; };
      const controls = [...document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea")].filter(seen);
      const unnamed = controls.filter((e) => !(e.textContent ?? "").trim() && !e.getAttribute("aria-label") && !e.getAttribute("title") && !e.labels?.length && !e.getAttribute("placeholder") && !e.getAttribute("aria-labelledby") && !e.querySelector("img[alt]:not([alt=''])") && !["submit", "button"].includes(e.type)).map(name);
      const zoomy = controls.filter((e) => /INPUT|SELECT|TEXTAREA/.test(e.tagName) && !/checkbox|radio|file|range|submit|button/.test(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16).map(name);
      const wide = [...document.querySelectorAll("body *")].filter((e) => seen(e) && e.getBoundingClientRect().right > w + 1 && !scrolls(e)).map(name);
      return { over: document.documentElement.scrollWidth - w, wide: wide.slice(0, 4), unnamed: unnamed.slice(0, 5), zoomy: zoomy.slice(0, 5), text: document.body.innerText, html: document.documentElement.outerHTML, title: document.title, h1: document.querySelectorAll("h1").length };
    }).catch((e) => ({ failed: e.message }));
    if (v.failed) { check(`${label}: can be read`, false, v.failed); await page.close(); return; }
    check(`${label}: fits the screen, nothing cut off sideways`, v.over <= 1, `${v.over}px too wide: ${v.wide.join(", ")}`);
    check(`${label}: every button and field has a name a screen reader can say`, !v.unnamed.length, v.unnamed.join(", "));
    if (size === "phone" && who !== "Zack") check(`${label}: typing doesn't make an iPhone zoom in`, !v.zoomy.length, `letters under 16px in ${v.zoomy.join(", ")}`);
    check(`${label}: no half-built words on screen`, !/\bundefined\b|\bNaN\b|\[object|Invalid Date|\$—/.test(v.text), (v.text.match(/.{0,40}(\bundefined\b|\bNaN\b|\[object|Invalid Date|\$—).{0,20}/) ?? [""])[0]);
    if (may) { const bad = leaks(v.html, may); check(`${label}: shows nothing that belongs to someone else`, !bad.length, bad.join(" ")); }
    times.push({ who, size, path, ms, calls: calls.length, steps: waterfall(calls) });
    await page.screenshot({ path: join(OUT, `${who}-${size}-${path.replace(/[^a-z0-9]+/gi, "_").slice(0, 50)}.png`), fullPage: true }).catch(() => undefined);
    await page.close();
  };

  // Knocking on other people's doors fills the shared log with refusals, so it waits until every
  // screen has been looked at and can't be blamed on one of them.
  const jobs = [], later = [];
  for (const size of quick ? ["phone"] : ["phone", "web"]) {
    for (const [name, paths] of Object.entries(CLIENT)) jobs.push(async () => {
      const ctx = await person(size); try { await signIn(ctx, name); check(`${name}, ${size}: can sign in`, true); } catch (e) { check(`${name}, ${size}: can sign in`, false, e.message); await ctx.close(); return; }
      for (const p of paths) await look(ctx, name, size, p, PEOPLE[name].may);
      // Al shares Ann's deal, so what she may open isn't someone else's to him.
      if (size === "phone" && name !== "Al") later.push(async () => { await pry(ctx, name); await ctx.close(); }); else await ctx.close();
    });
    jobs.push(async () => { const ctx = await person(size); await signIn(ctx, "Zack"); for (const p of AGENT) await look(ctx, "Zack", size, p, null); await ctx.close(); });
    jobs.push(async () => { const ctx = await person(size); for (const p of VISITOR) await look(ctx, "Visitor", size, p, []); if (size === "phone") later.push(async () => { await pry(ctx, "Visitor"); await ctx.close(); }); else await ctx.close(); });
  }

  // Asking the site itself for someone else's things, with a real signed-in browser.
  async function pry(ctx, name) {
    const get = (p, o = {}) => ctx.request.fetch(base + p, { maxRedirects: 0, failOnStatusCode: false, ...o });
    const may = PEOPLE[name]?.may ?? [];
    for (const [id, owner] of [[DOC("0a"), "Ann"], [DOC("a2"), "nobody"], [DOC("0b"), "Ben"], [DOC("0c"), "Cam"]]) {
      if (owner === name) { const r = await get(`/api/documents/${id}`); check(`${name}: opens their own paper`, r.status() >= 300 && r.status() < 400 && /object\/sign/.test(r.headers().location ?? ""), r.status()); continue; }
      const r = await get(`/api/documents/${id}`); check(`${name}: can't open ${owner === "nobody" ? "a paper Zack kept private" : `${owner}'s paper`}`, !/object\/sign/.test(r.headers().location ?? ""), `answered ${r.status()} ${r.headers().location}`);
    }
    for (const p of [`/deal?deal=${D("0a")}`, `/deal?deal=${D("0b")}&tab=docs`, `/deal?as=10000000-0000-4000-8000-00000000000b`, "/console", "/console/contacts", "/console/deals", `/deal/questionnaire?deal=${D("0a")}`]) {
      const r = await get(p, { headers: { rsc: "1" } }); const bad = leaks(await r.text(), may); check(`${name}: gets nothing of anyone else's from ${p}`, !bad.length, bad.join(" "));
    }
    for (const [p, o] of [["/api/backups/download?path=backups/staging/x.json.gz"], ["/api/cron/backup"], ["/api/cron/vault-mail"], ["/api/cron/send-scheduled"], ["/api/replies"], ["/api/texts/send", { method: "POST", data: { contactId: "10000000-0000-4000-8000-00000000000a", body: "hi" } }], ["/api/twilio/inbound", { method: "POST", form: { From: "+12565550111", Body: "STOP" } }]]) {
      const r = await get(p, o); check(`${name}: is turned away from ${p.split("?")[0]}`, [401, 403, 404].includes(r.status()), `answered ${r.status()}`);
    }
    const pic = await get("/api/homes/search?area=Huntsville"); const bad = /Secret Withheld|ZQ-MLS/.test(await pic.text()); check(`${name}: home search keeps private listing details out`, !bad, "a hidden address or agent-only note is in the answer");
    const r = await get("/auth/confirm?next=/%5Cevil.example"); check(`${name}: a sign-in link can't send them to another website`, !/evil\.example/.test(r.headers().location ?? ""), r.headers().location);
    if (name === "Visitor") await knock(get);
  }

  // What a stranger can start from the sign-in and sign-up forms.
  async function knock(get) {
    const h = (await get("/login")).headers();
    const want = { "x-frame-options": /SAMEORIGIN/, "content-security-policy": /frame-ancestors 'self'/, "x-content-type-options": /nosniff/, "referrer-policy": /strict-origin/, "strict-transport-security": /max-age/, "permissions-policy": /camera=\(self\), geolocation=\(self\)/ };
    const missing = Object.entries(want).filter(([k, re]) => !re.test(h[k] ?? "")).map(([k]) => k); if (h["x-powered-by"]) missing.push("x-powered-by is still sent");
    check("every page carries the browser safety settings", !missing.length, missing.join(", "));
    const post = (p, data) => get(p, { method: "POST", data });
    const ask = async (email) => { const said = []; for (let i = 0; i < 7; i++) { const r = await post("/api/sign-in/start", { email }); said.push(`${r.status()} ${await r.text()}`); } return said; };
    const [known, stranger] = await Promise.all([ask("owner@staging.invalid"), ask("nobody-we-know@verify.invalid")]);
    check("asking for a sign-in code says the same whether or not the person is known", known.join() === stranger.join(), `${known.at(-1)} / ${stranger.at(-1)}`);
    check("sign-in codes stop after five in an hour", known.filter((x) => x.startsWith("200")).length === 5 && known.at(-1).startsWith("429"), known.join(" | "));
    const far = "876-234-1234"; // Jamaica: shares +1, costs far more to text
    for (const [p, data] of [["/api/text-signup", { name: "Sample", phone: far }], ["/api/connect", { name: "Sample", phone: far, interest: "buying", wantsTexts: true, openedAt: 1 }], ["/api/sign-up/start", { name: "Sample", phone: far, interest: "buying", openedAt: 1 }]]) {
      const r = await post(p, data); check(`${p} won't text a number outside the US`, r.status() === 400, `answered ${r.status()} ${await r.text()}`);
    }
    const said = []; for (let i = 0; i < 6; i++) said.push((await post("/api/text-signup", { name: "Sample", phone: `256-234-123${i}` })).status());
    check("one sender can start five texted sign-ups an hour, no more", said.join() === "200,200,200,200,200,429", said.join());
  }

  // Two or three people at once: enough to be quick, few enough that timings mean something.
  const next = async () => { while (jobs.length) { const j = jobs.shift(); try { await j(); } catch (e) { check("the walk itself", false, e.message); } } };
  await Promise.all(Array.from({ length: workers }, next));
  jobs.push(...later); await next();
  await browser.close();
  return { checks: out, times };
}

// How many times a page has to wait on the database one after another (calls that overlap count once).
export function waterfall(calls) {
  let n = 0, end = -1;
  for (const c of [...calls].sort((a, b) => a.at - b.at)) { if (c.at >= end) { n++; end = c.at + c.ms; } else end = Math.max(end, Math.min(end, c.at + c.ms)); }
  return n;
}
