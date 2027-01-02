// Getting a home ready, start to finish, by tapping: Al picks a price, Zack sets it, Al approves the
// description, Zack asks for the final okay, Al gives it. Then a buyer's Tours and offers, and a listed
// home's numbers with less to show. Only where this copy of the code has those screens.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import chromiumBin from "@sparticuz/chromium";
import { CODE } from "./supabase.mjs";

const D = (x) => `20000000-0000-4000-8000-0000000000${x}`, SALE = D("0e"), HOME = D("0a");
const has = (p) => existsSync(new URL(`../src/app/deal/${p}`, import.meta.url));
export const here = has("price") && has("approve") && has("seller-glance.tsx");

export async function ready({ base, db, out }) {
  const res = []; const check = (name, ok, detail = "") => res.push({ name: `ready: ${name}`, ok: !!ok, detail: ok ? "" : String(detail).slice(0, 500) });
  const browser = await chromium.launch({ executablePath: await chromiumBin.executablePath(), args: chromiumBin.args, headless: true });
  const errors = [];
  const open = async (who, { dark = false, wide = false } = {}) => {
    const ctx = await browser.newContext({ viewport: wide ? { width: 1280, height: 800 } : { width: 390, height: 844 }, isMobile: !wide, hasTouch: !wide, reducedMotion: "reduce", colorScheme: dark ? "dark" : "light" });
    await ctx.route((u) => !["127.0.0.1", "localhost"].includes(u.hostname), (r) => r.abort());
    const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
    await page.goto(`${base}/login`);
    if (who === "zack") await page.getByRole("button", { name: /open my crm/i }).click();
    else {
      await page.getByRole("tab", { name: "Email" }).click();
      await page.locator('input[type="email"]').first().fill(`${who}@verify.invalid`); await page.getByRole("button", { name: "Email me a code" }).click();
      await page.locator('input[autocomplete="one-time-code"]').fill(CODE); await page.keyboard.press("Enter").catch(() => undefined);
    }
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
    return page;
  };
  const shot = (page, name) => page.screenshot({ path: join(out, `ready-${name}.png`), fullPage: true });
  const text = (page) => page.locator("body").innerText();
  const row = async (id) => (await db.query("select price, price_report, listing_copy from deals where id = $1", [id])).rows[0];
  const seen = (loc) => loc.first().waitFor({ timeout: 8000 }).then(() => true, () => false);
  const at = (p, id = SALE) => `${base}${p}${p.includes("?") ? "&" : "?"}deal=${id}`;
  // Nothing under the button that stays at the bottom, once they've scrolled all the way down.
  const covered = (page) => page.evaluate(() => { window.scrollTo(0, 1e6); const f = document.querySelector(".q-foot, .p-tabs")?.getBoundingClientRect(); const last = [...document.querySelectorAll(".p-main > *")].filter((e) => !e.contains(document.querySelector(".q-foot")) && e.getBoundingClientRect().height > 1).pop()?.getBoundingClientRect(); return f && last ? Math.round(last.bottom - f.top) : 0; });
  try {
    const al = await open("al"), zack = await open("zack", { wide: true });

    // Price: pick, see the net change, send it, and Zack sets it.
    await al.goto(at("/deal")); check("Home says a price report is waiting", /Look over your price report/.test(await text(al)), await text(al)); await shot(al, "home-waiting");
    check("one card with a button at a time, the rest are rows", (await al.locator(".fc-go").count()) === 1 && (await al.locator(".fc-card.is-also").count()) === 2, await text(al));
    await al.goto(at("/deal/price"));
    check("the last thing on the price report isn't under the button", (await covered(al)) <= 0, await covered(al));
    await al.getByRole("button", { name: "$1,409,000", exact: true }).click(); await shot(al, "price-no-costs");
    check("a price with no costs in has no net, only a line that Zack will go over it", /go over your costs/.test(await text(al)) && !/Estimated net/.test(await text(al)), await text(al));
    await al.getByRole("button", { name: "$1,289,000", exact: true }).click();
    check("the net goes with the price they tapped", /\$1,198,000/.test(await text(al)), await text(al));
    await al.getByRole("button", { name: /^Send \$1,289,000/ }).click();
    check("the price they sent is saved", await seen(al.getByText("You picked $1,289,000")) && (await row(SALE)).price_report.pick?.price === 1289000 && Number((await row(SALE)).price) === 399000, JSON.stringify((await row(SALE)).price_report.pick)); await shot(al, "price-sent");
    await al.goto(at("/deal")); check("then Home stops asking", !/Look over your price report/.test(await text(al)), await text(al));
    await zack.goto(`${base}/console`); check("Zack hears about it on Today", /1,289,000/.test(await text(zack)), (await text(zack)).slice(0, 400)); await shot(zack, "zack-today");
    await zack.goto(`${base}/console/deals?open=${SALE}`); await shot(zack, "zack-panels");
    await zack.getByRole("button", { name: "Set the price to $1,289,000" }).click(); await zack.getByRole("button", { name: "Set the price to $1,289,000" }).waitFor({ state: "detached" }).catch(() => undefined);
    check("Zack sets it with one tap", Number((await row(SALE)).price) === 1289000, (await row(SALE)).price);

    // Words: apply a suggestion, approve, and the page says what's next.
    await al.goto(at("/deal/description")); await al.getByRole("button", { name: /^Apply/ }).click();
    check("Apply puts the words in", /Two-car garage\./.test(await al.locator("textarea").inputValue()), await al.locator("textarea").inputValue()); await shot(al, "words-applied");
    await al.getByRole("button", { name: /^Approve & send/ }).click();
    check("their okay is saved with the words they saw", await seen(al.getByText("You approved this description")) && /Two-car garage\./.test(JSON.stringify((await row(SALE)).listing_copy.approved)), JSON.stringify((await row(SALE)).listing_copy)); await shot(al, "words-approved");
    await zack.goto(`${base}/console/deals?open=${SALE}`);
    await zack.getByRole("button", { name: /^Ask them to approve the listing/ }).click(); await seen(zack.getByRole("button", { name: "Take back the ask" }));

    // The final okay: a sheet first, "Not yet" changes nothing, then yes.
    await al.goto(at("/deal")); check("Home asks for the final okay first", /Approve your listing/.test(await al.locator("section.fc-card").innerText()) && (await al.locator(".fc-go").count()) === 1, await text(al)); await shot(al, "home-final-okay");
    await al.goto(at("/deal/approve")); await shot(al, "approve-ready");
    await al.getByRole("button", { name: "Approve my listing" }).click(); await seen(al.getByText("Approve your listing?")); await al.screenshot({ path: join(out, "ready-approve-sheet.png") });
    await al.getByRole("button", { name: "Not yet" }).click(); check("Not yet changes nothing", !(await row(SALE)).listing_copy.go, JSON.stringify((await row(SALE)).listing_copy));
    await al.getByRole("button", { name: "Approve my listing" }).click(); await al.getByRole("button", { name: "Yes, approve it" }).click();
    check("their final okay is saved", await seen(al.getByText("You approved your listing")), JSON.stringify((await row(SALE)).listing_copy)); await shot(al, "approve-done");
    await al.goto(at("/deal")); await shot(al, "home-approved");
    await db.query("update deals set price = 1300000 where id = $1", [SALE]); await al.goto(at("/deal/approve"));
    check("a new price asks again", /price changed since you approved/.test(await text(al)), await text(al)); await shot(al, "approve-price-moved");

    // A buyer: Tours from the bar, offers from Home.
    const cam = await open("cam"); await cam.goto(at("/deal", D("c2"))); await shot(cam, "buyer-home");
    await cam.locator(".p-tabs").getByText("Tours").click(); check("Tours opens from the bar", await seen(cam.getByText("Coming up")), await text(cam));
    await cam.goto(at("/deal", D("c2"))); await cam.locator(".bg-tile", { hasText: "Offers" }).click(); check("offers open from Home", await seen(cam.getByText("The seller countered")), await text(cam));

    // Getting pre-approved: a row while the wish list waits, its own page, and the small "i" opens.
    if (has("loan.tsx")) {
      await cam.goto(at("/deal", D("c2"))); check("one filled next step at a time", await cam.locator(".fc-go").count() === 1, await text(cam));
      await cam.getByText("Get pre-approved").first().click(); check("getting pre-approved opens from Home", await seen(cam.getByText("Talk to two or three lenders")), await text(cam)); await shot(cam, "loan");
      await cam.locator(".ln-steps .c-i").first().click(); check("its i opens", await seen(cam.locator("dialog[open]", { hasText: "pre-qualified" })), await text(cam)); await shot(cam, "loan-tip");
      await db.query("update client_forms set answers = answers || '{\"pre\":\"Yes\"}' where deal_id = $1", [D("c2")]); await cam.goto(at("/deal?tab=loan", D("c2")));
      check("someone who has the letter sees that first", (await cam.locator(".p-main section h2").first().innerText()).startsWith("Already have"), await text(cam));
      await db.query("update client_forms set answers = answers || '{\"pre\":\"Paying cash\"}' where deal_id = $1", [D("c2")]); await cam.goto(at("/deal", D("c2")));
      check("paying cash: no lender steps on Home", !(await text(cam)).includes("Get pre-approved"), await text(cam));
      await db.query("update client_forms set answers = answers - 'pre' where deal_id = $1", [D("c2")]);
    }

    // A listed home's numbers: each leads to the rest, and what isn't in is left out.
    await al.goto(at("/deal", HOME)); await al.locator(".sg-grid .bg-tile", { hasText: "Online views" }).click(); await al.waitForTimeout(200);
    check("the views tile goes to the views", await al.evaluate(() => { const y = document.querySelector("#reach").getBoundingClientRect().top; return y >= 0 && y < 200; }));
    await al.locator(".sg-grid .bg-tile", { hasText: "Showings" }).click(); check("the showings tile goes to the showings", await seen(al.getByText("So far")), await text(al));
    await db.query("update listing_stats set saves = null where deal_id = $1", [HOME]); await db.query("delete from listing_stats where deal_id = $1 and stat_date = (select max(stat_date) - 2 from listing_stats where deal_id = $1)", [HOME]);
    await al.goto(at("/deal", HOME)); let t = await al.locator("section", { hasText: "Your listing at a glance" }).innerText();
    check("no saves reported means no saves tile", !/Saves/.test(t) && /Online views/.test(t), t); await shot(al, "glance-three");
    check("a day nobody reported isn't a zero", (await al.locator(".rd-week li").nth(4).innerText()).startsWith("–"), await al.locator(".rd-week").innerText());
    await db.query("delete from listing_stats where deal_id = $1", [HOME]); await al.goto(at("/deal", HOME)); t = await al.locator("section", { hasText: "Your listing at a glance" }).innerText();
    check("no views in means no views tile", !/views/i.test(t) && /Showings/.test(t) && !(await al.locator("#reach").count()), t); await shot(al, "glance-two");

    // Earlier updates (0039): a new one goes on top, the one before stays, and Zack can take one off.
    if (has("updates.tsx")) {
      const deal = zack.locator(`#deal-${HOME}`), under = () => al.locator(".u-past").innerText();
      await zack.goto(`${base}/console/deals?open=${HOME}`); await deal.locator('textarea[name="latest_update"]').fill("ZQ-ANN brand new update"); await deal.getByRole("button", { name: "Save", exact: true }).first().click(); await zack.waitForTimeout(800);
      await db.query("update deal_updates set created_at = now() - interval '1 hour' where deal_id = $1 and body like '%brand new%'", [HOME]);
      await zack.reload(); await deal.locator('textarea[name="latest_update"]').fill("ZQ-ANN newest of all"); await deal.getByRole("button", { name: "Save", exact: true }).first().click(); await zack.waitForTimeout(800);
      await al.goto(at("/deal", HOME));
      check("the update before the newest stays on the page", /newest of all/.test(await al.locator(".c-bubble").first().innerText()) && /brand new update/.test(await under()) && !/newest of all/.test(await under()), await under());
      await al.locator(".u-more summary").click(); check("older ones open with one tap", await seen(al.getByText("ZQ-ANN earlier update 4"))); await shot(al, "updates-open");
      await zack.reload(); await deal.locator(".past-updates summary").click(); await zack.locator(".past-updates[open]").screenshot({ path: join(out, "ready-updates-console.png") });
      await deal.locator(".past-updates li", { hasText: "brand new update" }).getByRole("button").click(); await zack.waitForTimeout(800); await al.reload();
      check("one Zack removes is gone from the client's page", !/brand new update/.test(await text(al)), await under());
      // The wiring warning shows from the contract on, and not before.
      const ben = await open("ben"); await ben.goto(at("/deal", D("0b"))); check("a buyer under contract sees the wiring warning", /Before you wire any money/.test(await text(ben)), await text(ben));
      await ben.locator(".u-wire .c-i").click(); check("its i opens the longer answer", await seen(ben.getByRole("dialog").getByText(/number you looked up yourself/))); await shot(ben, "wire");
      // The checklist explains a step still ahead, and leaves a finished one alone.
      const step = (w) => ben.locator(".c-timeline li", { hasText: w });
      check("a finished step has no i", !(await step("agreement").locator(".c-i").count()) && (await step("inspection").locator(".c-i").count()) === 1, await ben.locator(".c-timeline").innerText());
      await ben.keyboard.press("Escape"); await step("inspection").locator(".c-i").click(); check("the inspection's i says what happens", await seen(ben.getByRole("dialog").getByText(/written report with photos/))); await shot(ben, "checklist-tip");
      await ben.keyboard.press("Escape"); await ben.locator(".c-timeline").screenshot({ path: join(out, "ready-checklist.png") });
      check("a home that's only listed has no wiring warning", !(await al.locator(".u-wire").count()));
    }

    // After closing: the seller's wrap-up. Ticks stay, and it asks for nothing.
    if (has("sold.tsx")) {
      const SOLD = D("0f");
      await al.goto(at("/deal", SOLD)); await al.getByRole("link", { name: /Open your wrap-up/ }).click(); await al.waitForURL(/tab=sold/);
      check("Home leads a seller to their wrap-up", await seen(al.getByText("Congratulations! Your home is sold.")), await text(al));
      check("the closing company is named, and no net is guessed", /Sample Title pays off any mortgage/.test(await text(al)) && !/net/i.test(await al.locator(".sw-top").innerText()), await text(al));
      await al.getByLabel(/Set up mail forwarding/).check(); await al.reload();
      check("a tick on the moving checklist is still there after a reload", await seen(al.getByText("1 of 8 done")), await text(al));
      check("the page asks for nothing: no boxes to fill in, only ticks", !(await al.locator(".p-main :is(input:not([type=checkbox]), textarea)").count()), await text(al)); await shot(al, "sold");
      const wide = await open("al", { wide: true }); await wide.goto(at("/deal?tab=sold", SOLD)); await shot(wide, "sold-wide");
      const late = await open("al", { dark: true }); await late.goto(at("/deal?tab=sold", SOLD)); await shot(late, "sold-dark");
      // Under contract it opens early, with nothing said to be done yet.
      await db.query("update deals set stage = 4 where id = $1", [HOME]); await al.goto(at("/deal?tab=sold", HOME));
      check("before closing it's a look ahead", /Get a head start on your move/.test(await text(al)) && !/Congratulations/.test(await text(al)) && !(await al.locator(".sw-steps .is-done").count()), await text(al)); await shot(al, "sold-soon");
      await db.query("update deals set stage = 2 where id = $1", [HOME]); await al.goto(at("/deal?tab=sold", HOME));
      check("a home still for sale has no wrap-up", !/After closing|Congratulations/.test(await text(al)), await text(al));
    }

    // The same screens in the dark, for people whose phone is set that way.
    const night = await open("al", { dark: true });
    await db.query("insert into listing_stats (deal_id, address, stat_date, source, views, saves) select $1,'7 Cotton Test Ct', current_date - g, s, 1100 + g * 90, 3 from generate_series(1, 14) g, unnest(array['Zillow','Realtor.com']) s", [HOME]);
    for (const [name, p, id] of [["home", "/deal", HOME], ["price", "/deal/price", SALE], ["description", "/deal/description", SALE], ["approve", "/deal/approve", SALE]]) { await night.goto(at(p, id)); await shot(night, `dark-${name}`); }
    const camNight = await open("cam", { dark: true }); for (const tab of ["tours", "offers"]) { await camNight.goto(at(`/deal?tab=${tab}`, D("c2"))); await shot(camNight, `dark-${tab}`); }
    check("nothing broke in the browser", !errors.length, errors.join(" | "));
  } catch (e) { check("got to the end", false, e.stack ?? e.message); }
  await browser.close();
  return res;
}
