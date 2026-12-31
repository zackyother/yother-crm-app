// What a client would notice: a page that didn't load says so, the next date really is next, a net that
// isn't known isn't shown, going Back keeps their search, and nobody gets signed out after an hour.
// Changes the made-up rows, so it runs after the walk.
import { join } from "node:path";
import { chromium } from "playwright-core";
import chromiumBin from "@sparticuz/chromium";
import { CODE } from "./supabase.mjs";

const D = (x) => `20000000-0000-4000-8000-0000000000${x}`;

export async function client({ base, db, supabase, out }) {
  const res = []; const check = (name, ok, detail = "") => res.push({ name: `client: ${name}`, ok: !!ok, detail: ok ? "" : String(detail).slice(0, 500) });
  const browser = await chromium.launch({ executablePath: await chromiumBin.executablePath(), args: chromiumBin.args, headless: true });
  const open = async (name) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
    await ctx.route((u) => !["127.0.0.1", "localhost"].includes(u.hostname), (r) => r.abort());
    const page = await ctx.newPage(); await page.goto(`${base}/login`);
    await page.getByRole("tab", { name: "Email" }).click();
    await page.locator('input[type="email"]').first().fill(`${name}@verify.invalid`); await page.getByRole("button", { name: "Email me a code" }).click();
    await page.locator('input[autocomplete="one-time-code"]').fill(CODE); await page.keyboard.press("Enter").catch(() => undefined);
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
    return page;
  };
  const shot = (page, name) => page.screenshot({ path: join(out, `client-${name}.png`), fullPage: true });
  const text = (page) => page.locator("body").innerText();
  const settle = async (page) => { await page.waitForTimeout(350); await page.waitForLoadState("networkidle"); };   // a search waits a moment before it asks
  const day = (iso) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" });
  try {
    // ---- The code screen: a mistyped code, then the right one pasted the way an email shows it
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" }), guest = await ctx.newPage();
    await guest.goto(`${base}/auth/confirm?token_hash=used-up&type=email&next=${encodeURIComponent("/deal?tab=docs")}`);
    check("a used-up email link says so on the sign-in page", /expired or was already used/.test(await text(guest)), await text(guest));
    await guest.getByRole("tab", { name: "Email" }).click(); await guest.locator('input[type="email"]').first().fill("al@verify.invalid"); await guest.getByRole("button", { name: "Email me a code" }).click();
    const box = guest.locator('input[autocomplete="one-time-code"]'); await box.fill(CODE === "000000" ? "111111" : "000000");
    const said = await guest.locator(".p-err").innerText({ timeout: 8000 }).catch(() => ""); check("a mistyped code isn't called expired", /newest email/.test(said) && !/expired/.test(said), said); await shot(guest, "wrong-code");
    await box.focus(); await guest.keyboard.insertText(`${CODE.slice(0, 3)} ${CODE.slice(3)}`);
    check("a code pasted with a space signs them in, on the page they were headed to", await guest.waitForURL((u) => u.pathname === "/deal" && u.search === "?tab=docs", { timeout: 15000 }).then(() => true, () => false), guest.url());
    await ctx.close();

    // ---- Al sells 7 Cotton Test Ct with Ann
    const al = await open("al");
    supabase.broken = /^\/rest\/v1\/(deals|offers|deal_documents)$/;
    for (const [p, never] of [["/deal", /Your next move|started/i], ["/deal?tab=offers", /No offers yet/], ["/deal?tab=docs", /No documents yet/]]) {
      await al.goto(base + p); const t = await text(al);
      check(`${p}: a failed read says the page didn't load`, /This page didn.t load/.test(t) && !never.test(t), t);
    }
    await shot(al, "didnt-load");
    supabase.broken = null; await al.getByRole("button", { name: "Try again" }).click();
    check("Try again brings the page back", await al.getByText("listing agreement").first().waitFor({ timeout: 8000 }).then(() => true, () => false), await text(al));

    await db.query(`update deals set next_deadline_at = now() - interval '2 days', next_deadline_label = 'Old deadline', closing_on = null where id = $1`, [D("0a")]);
    await db.query("delete from deal_steps where deal_id = $1", [D("0a")]);
    await db.query(`insert into deal_steps (deal_id, label, due_at, done, sort) values ($1,'Review closing documents',now() + interval '20 days',false,1), ($1,'Late step',now() - interval '3 days',false,2), ($1,'Appraisal',now() + interval '9 days',false,3), ($1,'Inspection',now() + interval '4 days',false,4)`, [D("0a")]);
    await al.goto(`${base}/deal?deal=${D("0a")}`);   // Al has a second sale
    const next = await al.locator(".c-hero .c-next").innerText(), dates = await al.locator(".c-date b:not(.c-tile b)").allInnerTexts();
    check("Up next is the soonest date still ahead", /Inspection/.test(next), next);
    check("Key dates run in date order, and a step that only mentions closing isn't the closing", String(dates) === "Inspection,Appraisal,Review closing documents" && !(await al.locator(".is-closing").count()), dates);
    check("no old date stands as what's next", !/Old deadline/.test(await text(al)) && !/Late step/.test(await al.locator(".c-timeline li.is-next").innerText()), await al.locator(".c-timeline").innerText());

    await db.query(`insert into offers (deal_id, label, price, concessions, est_costs, net_to_seller, status) values ($1,'No costs yet',500000,1000,null,499000,'open')`, [D("0a")]);
    await al.goto(`${base}/deal?tab=offers&deal=${D("0a")}`); let net = await al.locator(".c-net").innerText();
    check("a net without selling costs isn't shown", /Not in yet/.test(net) && !/499,000/.test(net), net); await shot(al, "net-not-in");
    await al.getByRole("tab", { name: /offer one/ }).click(); await al.waitForURL(/offer=/); await al.getByText("$390,000").waitFor({ timeout: 5000 }).catch(() => undefined);
    net = await al.locator(".c-net").innerText(); check("a net with them is", /390,000/.test(net), net);

    // An hour on, the sign-in has to be renewed. A page can't save the new one, but its activity note does.
    const jar = async () => (await al.context().cookies()).filter((c) => /auth-token$/.test(c.name));
    const [c] = await jar(), was = JSON.parse(Buffer.from(c.value.replace(/^base64-/, ""), "base64url").toString());
    await al.context().addCookies([{ ...c, value: `base64-${Buffer.from(JSON.stringify({ ...was, expires_at: Math.floor(Date.now() / 1000) - 60 })).toString("base64url")}` }]);
    const noted = al.waitForResponse((r) => r.url().endsWith("/api/track")); await al.goto(`${base}/deal?tab=market`); await noted; await settle(al);
    const [now] = await jar(), left = JSON.parse(Buffer.from(now.value.replace(/^base64-/, ""), "base64url").toString()).expires_at - Date.now() / 1000;
    check("opening a page keeps them signed in", left > 3000, `${left}s left`);
    const seen = await db.query("select action from client_activity where contact_id = '10000000-0000-4000-8000-00000000001a'");
    check("and Zack still sees what they opened", ["home", "offers", "market"].every((a) => seen.rows.some((r) => r.action === a)), JSON.stringify(seen.rows));

    // ---- Cam closed on a home, then on land
    await db.query("update deals set status = 'cancelled' where id = $1", [D("c2")]);
    await db.query("insert into deal_homes (deal_id, address) values ($1, '3 Old Tour Rd')", [D("0c")]);
    const cam = await open("cam"); await cam.goto(`${base}/deal`); await settle(cam);
    const line = cam.locator(".hub-year li").filter({ hasText: "homestead" });
    check("time passing doesn't tick the homestead filing", !(await line.getAttribute("class")).includes("is-done") && /by Dec 31/.test(await line.innerText()), await line.innerText());
    check("tours are gone after closing", !/Homes to see|Old Tour/.test(await text(cam)));
    await cam.locator(".hub-rem").filter({ hasText: "homestead" }).getByRole("button", { name: "Mark done" }).click();
    check("marking it done does", (await line.getAttribute("class")).includes("is-done"));
    await shot(cam, "closed-home");
    await db.query("update deals set is_land = true where id = $1", [D("0c")]); await cam.goto(`${base}/deal`); await settle(cam);
    const land = await text(cam); check("land after closing says nothing about a house", !/homestead|HVAC|smoke|locks|seasonal|renovat|the house|Welcome home!/i.test(land) && /Property taxes|property taxes/.test(land), land.match(/.{0,40}(homestead|HVAC|smoke|locks|seasonal|renovat|the house|Welcome home!).{0,30}/i)?.[0]);
    await shot(cam, "closed-land");

    // ---- Ben looks for a home. Sixty at one price, so the order between them is up to the database.
    await db.query(`insert into listings (listing_key, source, standard_status, list_price, unparsed_address, city, internet_address_display_yn, internet_entire_listing_display_yn, on_market_date, latitude, longitude, primary_photo_url)
      select 'TIE-' || lpad(g::text, 3, '0'), 'mls', 'Active', 250000, g || ' Tie St', 'Tieville', true, true, current_date, 34.7, -86.6, 'https://photos.invalid/x.jpg' from generate_series(1, 60) g`);
    await db.query(`insert into open_houses (open_house_key, listing_key, start_at, end_at) values ('oh1','TIE-001',now() + interval '9 days',now() + interval '9 days 2 hours')`);
    const ben = await open("ben");

    // Add to calendar: a button on each showing ahead and each key date, and one for the whole day.
    const noon = `((now() at time zone 'America/Chicago')::date + 3 + time '13:00') at time zone 'America/Chicago'`;
    await db.query("delete from deal_homes where deal_id = $1", [D("0b")]);
    await db.query(`insert into deal_homes (deal_id, address, tour_at, sort) values ($1,'11 Cal Sample St, Huntsville, AL 35801',${noon},1), ($1,'12 Cal Sample St, Huntsville, AL 35801 (time not confirmed yet)',${noon} + interval '15 minutes',2), ($1,'13 Cal Sample St (showing cancelled)',null,3), ($1,'14 Cal Sample St',now() - interval '1 day',4)`, [D("0b")]);
    await db.query(`insert into deal_steps (deal_id, label, due_at, done, sort) values ($1,'Cal inspection',((now() at time zone 'America/Chicago')::date + 6)::timestamp at time zone 'America/Chicago',false,90)`, [D("0b")]);
    await db.query(`insert into deal_steps (deal_id, label, due_at, done, sort) values ($1,'Cal gone by',((now() at time zone 'America/Chicago')::date + time '00:01') at time zone 'America/Chicago',false,91)`, [D("0b")]);
    await ben.goto(`${base}/deal`); await settle(ben);
    check("only showings still ahead have a calendar button", (await ben.locator(".c-tour .cal-add").count()) === 2, await ben.locator(".c-tours").innerText());
    check("so does each key date", (await ben.locator(".c-date .cal-add").count()) === (await ben.locator(".c-date").count()) - 1 && !(await ben.locator(".c-date").filter({ hasText: "Cal gone by" }).locator(".cal-add").count()));
    await ben.locator(".c-tour .cal-add").nth(1).click(); const sheet = ben.locator("dialog.c-sheet[open]");
    check("it opens, names three calendars and says the time isn't confirmed", (await sheet.locator(".cal-rows a").count()) === 3 && /isn't confirmed yet/.test(await sheet.innerText()), await sheet.innerText()); await ben.screenshot({ path: join(out, "client-calendar-sheet.png") });
    const href = await sheet.locator(".cal-rows a").first().getAttribute("href"); await sheet.getByRole("button", { name: "Close" }).click(); check("and closes", (await ben.locator("dialog.c-sheet[open]").count()) === 0);
    await ben.locator(".cal-big").click(); const whole = await ben.locator("dialog.c-sheet[open] .cal-rows a").evaluateAll((l) => l.map((x) => x.getAttribute("href"))); await ben.screenshot({ path: join(out, "client-calendar-day.png") }); await ben.keyboard.press("Escape");
    // From an iPhone's Home Screen icon the file goes to the share sheet, and the page stays put.
    const icon = await ben.context().newPage(); await icon.addInitScript(() => { Object.defineProperty(navigator, "standalone", { value: true }); navigator.canShare = () => true; navigator.share = async (d) => { window.shared = `${d.files[0].name} ${d.files[0].type} ${await d.files[0].text()}`; }; });
    await icon.goto(`${base}/deal`); await icon.locator(".cal-big").click(); await settle(icon); await icon.locator("dialog.c-sheet[open] .cal-rows a").first().click(); await icon.waitForFunction(() => window.shared, null, { timeout: 5000 }).catch(() => undefined);
    const sent = await icon.evaluate(() => window.shared ?? ""); check("from the Home Screen icon, the file is shared and the page stays", /^calendar\.ics text\/calendar BEGIN:VCALENDAR/.test(sent) && icon.url() === `${base}/deal`, `${icon.url()} ${sent}`); await icon.close();
    const got = async (page, p) => { const r = await page.context().request.get(base + p, { maxRedirects: 0, failOnStatusCode: false }); return { status: r.status(), type: r.headers()["content-type"] ?? "", keep: r.headers()["cache-control"] ?? "", body: await r.text() }; };
    const mine = await got(ben, href), day2 = await got(ben, whole[0]), one = await got(ben, whole[2]), kd = await got(ben, `/api/calendar?deal=${D("0b")}&date=all`);
    check("the file is a calendar file nobody stores", mine.status === 200 && /^text\/calendar/.test(mine.type) && /no-store/.test(mine.keep) && /SUMMARY:Not confirmed yet/.test(mine.body) && /STATUS:TENTATIVE/.test(mine.body), JSON.stringify(mine));
    check("the day is two entries, or one for calendars that want one", day2.body.split("BEGIN:VEVENT").length === 3 && one.body.split("BEGIN:VEVENT").length === 2 && /2 showings with/.test(one.body), day2.body + one.body);
    check("key dates are all day", /DTSTART;VALUE=DATE:\d{8}/.test(kd.body) && /Cal inspection/.test(kd.body) && !/Cal gone by/.test(kd.body), kd.body);
    for (const [name, page] of [["another client", al], ["someone signed out", await (await browser.newContext()).newPage()]]) for (const p of [href, ...whole.filter((x) => x.startsWith("/")), `/api/calendar?deal=${D("0b")}&date=all`]) {
      const r = await got(page, p); check(`${name} gets nothing from ${p.replace(/[0-9a-f-]{36}/g, "…")}`, r.status !== 200 && !/VEVENT|Cal Sample|Cal inspection/.test(r.body), `${r.status} ${r.body}`);
    }
    const old = await got(ben, `/api/calendar?deal=${D("0b")}&tour=${D("99")}`); check("an old button leads back to their page", old.status === 404 && /Back to your page/.test(old.body), JSON.stringify(old));
    supabase.broken = /^\/rest\/v1\/deal_homes$/; const slow = await got(ben, href); supabase.broken = null; check("a failed read says so", slow.status === 503 && /didn't load/.test(slow.body), JSON.stringify(slow));
    const list = ben.locator(".hs-grid .hc"), count = () => ben.locator(".hs-head b").innerText();
    const kept = async () => (await db.query("select criteria from home_search_state where contact_id = '10000000-0000-4000-8000-00000000000b'")).rows[0]?.criteria;
    await ben.goto(`${base}/homes?area=Tieville%2C%20AL`); await settle(ben);
    check("“Tieville, AL” finds the town", /^60 homes/.test(await count()), await count());
    const tag = await ben.locator(".hc-tag.open").first().innerText();
    check("an open house says which day", tag.includes(day(Date.now() + 9 * 864e5)), tag); await shot(ben, "homes");
    await ben.locator(".hs-sort").selectOption("price_asc"); await ben.waitForURL(/sort=price_asc/); await settle(ben);
    await list.first().getByRole("button", { name: "Not for me" }).click();
    for (let i = 0; i < 12 && (await list.count()) < 59; i++) { await ben.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await ben.waitForTimeout(400); }
    const all = await list.locator(".hc-addr").allTextContents();
    check("scrolling shows every home once, even after hiding one", all.length === 59 && new Set(all).size === 59 && /^59 /.test(await count()), `${all.length} shown, ${new Set(all).size} different, ${await count()}`);

    const second = list.nth(1), addr = await second.locator(".hc-addr").textContent();
    await second.getByRole("button", { name: /^Save/ }).click(); await ben.waitForTimeout(1800);
    await second.locator("a.hc-link").click(); await ben.waitForURL(/\/homes\/TIE/); await settle(ben);
    check("a home's page leads back to their search", /sort=price_asc/.test(await ben.locator("a.h-back").getAttribute("href").catch(() => "") ?? ""));
    await ben.goBack(); await ben.waitForURL(/\/homes\?/); await ben.waitForTimeout(2000);
    check("Back keeps the search, the homes and the hearts", (await ben.locator(".hs-sort").inputValue()) === "price_asc" && (await list.count()) === 59 && await ben.getByRole("button", { name: `Remove ${addr} from saved homes` }).isVisible(), `${ben.url()} ${await list.count()}`);
    let k = await kept(); check("and their last search is still that one", k?.sort === "price_asc" && /Tieville/.test(k?.area), JSON.stringify(k));

    await ben.getByRole("button", { name: /♥ Saved/ }).click(); await ben.waitForURL(/picks=like/); await settle(ben);
    check("Saved shows the hearts", /^2 homes|^1 home/.test(await count()), await count());
    await ben.getByRole("button", { name: /♥ Saved/ }).click(); await ben.waitForURL((u) => !/picks/.test(u.search)); await settle(ben); await ben.waitForTimeout(1800);
    k = await kept(); check("tapping Saved again goes back to the search, still remembered", /^59 /.test(await count()) && k?.sort === "price_asc", `${await count()} ${JSON.stringify(k)}`);
    await ben.goto(`${base}/homes?picks=like`); await settle(ben); await ben.waitForTimeout(500);
    k = await kept(); check("opening Saved from the dashboard leaves the last search alone", k?.sort === "price_asc", JSON.stringify(k));

    await ben.goto(`${base}/homes?area=Tieville`); await settle(ben); supabase.broken = /^\/rest\/v1\/listings$/;
    await ben.locator(".hs-sort").selectOption("beds");
    check("a search that fails says so instead of searching forever", await ben.getByText(/That search didn.t load/).waitFor({ timeout: 5000 }).then(() => true, () => false), await count()); await shot(ben, "search-failed");
    supabase.broken = null; await ben.getByRole("button", { name: "Try again" }).click(); await settle(ben);
    check("and Try again finishes it", /^59 /.test(await count()), await count());
    await ben.locator(".hs-search input").focus(); await ben.waitForTimeout(600);
    check("the search box suggests towns", await ben.locator('#hs-places option[value="Tieville"]').count() === 1);
  } catch (e) { check("the run itself", false, e.stack); } finally { supabase.broken = null; await browser.close(); }
  return res;
}
