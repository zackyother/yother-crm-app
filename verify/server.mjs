// Zack's side of the portal and the jobs behind it: long lists, who lands on a new deal, texts waiting
// to go out, suggested replies. Adds people to the made-up database, and takes them out again.
import { join } from "node:path";
import chromiumBin from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import { as } from "./db.mjs";

const ANN = "10000000-0000-4000-8000-00000000000a", BEN = "10000000-0000-4000-8000-00000000000b", CAM = "10000000-0000-4000-8000-00000000000c";
const BENS_DEAL = "20000000-0000-4000-8000-00000000000b", BEN_SIGN_IN = "00000000-0000-4000-8000-00000000000b";

export async function server({ base, db, out }) {
  const res = []; const check = (name, ok, detail = "") => res.push({ name: `server: ${name}`, ok: !!ok, detail: ok ? "" : String(detail).slice(0, 400) });
  const rows = async (sql, args) => (await db.query(sql, args)).rows;

  // Two families with the same household name.
  const [x, y] = (await rows("insert into contacts (name, type, household) values ('Sample: Xavier Smith','Buyer','Smith'), ('Sample: Yolanda Smith','Seller','smith ') returning id")).map((r) => r.id);
  const [home] = await rows("insert into buyer_homes (contact_id, address, status) values ($1, '3 Smith Sample Way', 'Offer') returning id", [x]);
  await db.query("update buyer_homes set status = 'Under contract' where id = $1", [home.id]);
  const on = await rows("select dc.contact_id from deal_clients dc join deals d on d.id = dc.deal_id where d.source_buyer_home_id = $1", [home.id]);
  check("a new deal starts with its own buyer, never someone who only shares a household name", on.length === 1 && on[0].contact_id === x, JSON.stringify(on));
  const [prop] = await rows("insert into properties (address, city, status) values ('4 Smith Sample Way', 'Huntsville', 'Active') returning id");
  await db.query("insert into property_sellers (property_id, contact_id) values ($1, $2)", [prop.id, y]);
  await db.query("update properties set status = 'Pending' where id = $1", [prop.id]);
  const sellers = await rows("select dc.contact_id from deal_clients dc join deals d on d.id = dc.deal_id where d.property_id = $1", [prop.id]);
  check("and with its own sellers", sellers.length === 1 && sellers[0].contact_id === y, JSON.stringify(sellers));

  // Taken off a deal: the text about it doesn't go.
  await db.query("insert into deal_clients (deal_id, contact_id) values ($1, $2)", [BENS_DEAL, CAM]);
  await db.query("insert into messages (contact_id, deal_id, direction, body, status, purpose, scheduled_for) values ($1, $3, 'out', 'q1', 'scheduled', 'page-alert', now()), ($2, $3, 'out', 'q2', 'scheduled', 'page-alert', now()), ($1, $3, 'out', 'q3', 'scheduled', null, now())", [CAM, BEN, BENS_DEAL]);
  await db.query("delete from deal_clients where deal_id = $1 and contact_id = $2", [BENS_DEAL, CAM]);
  const q = Object.fromEntries((await rows("select body, status from messages where body in ('q1','q2','q3')")).map((r) => [r.body, r.status]));
  check("removing a client cancels only their own waiting page text", q.q1 === "canceled" && q.q2 === "scheduled" && q.q3 === "scheduled", JSON.stringify(q));
  await db.query("delete from messages where body in ('q1','q2','q3')");

  const there = async (t) => (await rows("select to_regclass($1) t", [`public.${t}`]))[0].t !== null;   // the live code has fewer features
  // The assistant's cost can't be made up from a browser.
  if (await there("assistant_usage")) {
  await db.query("update assistant_settings set enabled = true where id = 1");
  const begun = (await as(db, { id: BEN_SIGN_IN, role: "authenticated" }, (t) => t.query("select assistant_begin() r"))).rows[0].r;
  const finish = (who) => as(db, who, (t) => t.query("select assistant_finish($1, 'm', 1, 1, 0.75)", [begun.id])).then(() => true, () => false);
  check("a client can't fill in what a message cost", begun.ok && !(await finish({ id: BEN_SIGN_IN, role: "authenticated" })), JSON.stringify(begun));
  check("the site's server can", await finish({ role: "service_role" }) && Number((await rows("select cost_usd c from assistant_usage where id = $1", [begun.id]))[0].c) === 0.75);

  }
  // Suggested replies: only ever to the newest text.
  if (await there("reply_drafts")) {
  const [older, newer] = (await rows("insert into messages (contact_id, direction, body, status, created_at) values ($1, 'in', 'older question', 'received', now() + interval '1 minute'), ($1, 'in', 'newer question', 'received', now() + interval '2 minutes') returning id", [ANN])).map((r) => r.id);
  const waiting = async () => (await (await fetch(`${base}/api/replies`, { headers: { authorization: "Bearer verify-cron" } })).json()).waiting.filter((w) => w.contactId === ANN).map((w) => w.messageId);
  const first = await waiting(); check("a reply is suggested for the newest text only", String(first) === newer, `${first}, not ${newer}`);
  await db.query("insert into reply_drafts (message_id, contact_id, body) values ($1, $2, 'draft')", [newer, ANN]);
  const then = await waiting(); check("once that has a draft, an older text doesn't get one", !then.length, `${then} (older is ${older})`);

  }
  // More people than Supabase hands over at once.
  await db.query("update contacts set type = 'Buyer', tier = 'C', household = 'House ' || right(name, 3) where name like 'Sample: Person %'");
  await db.query("insert into contacts (name, type, phone) select 'Sample: Lender ' || lpad(g::text, 4, '0'), 'Lender', '256-555-0100' from generate_series(1, 1050) g");
  const [n] = await rows("select count(*)::int total, count(*) filter (where tier = 'C')::int c from contacts");
  const browser = await chromium.launch({ executablePath: await chromiumBin.executablePath(), args: chromiumBin.args, headless: true });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  try {
    await page.goto(`${base}/login`); await page.getByRole("button", { name: /open my crm/i }).click(); await page.waitForURL(/console/);
    await page.goto(`${base}/console/reports`);
    const tier = await page.locator("li", { hasText: "Tier C" }).innerText(); check("Reports counts everyone in a tier", tier.includes(String(n.c)), `${tier}, not ${n.c}`);
    await page.goto(`${base}/console/contacts`);
    check("Contacts says how many there are", (await page.locator("section").innerText()).includes(`${n.total.toLocaleString("en-US")} contacts`));
    let seen = 0; for (let p = 1; p < 40; p++) { seen += await page.locator(".contact-list .row-link").count(); const next = page.getByRole("link", { name: /^Next/ }); if (!(await next.count())) break; await next.click(); await page.waitForURL(new RegExp(`page=${p + 1}\\b`)); }
    check("and every one can be reached", seen === n.total, `${seen} of ${n.total}`);
    await page.goto(`${base}/console/contacts?page=2`);
    for (const [s, w, h] of [["phone", 390, 844], ["web", 1280, 800]]) {
      await page.setViewportSize({ width: w, height: h }); await page.locator(".pager").scrollIntoViewIfNeeded(); await page.screenshot({ path: join(out, `server-contacts-page-${s}.png`) });
      check(`Contacts pages, ${s}: nothing runs off the side`, await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    }
    await page.goto(`${base}/console/deals`);
    check("the last buyer in the alphabet can be put on a deal", await page.locator('select[name="contact_id"]').first().locator("option", { hasText: "Yolanda Smith" }).count() === 1);
    await page.goto(`${base}/console/vendors`);
    check("the last lender can be recommended", await page.getByRole("link", { name: "Sample: Lender 1050" }).count() === 1);
    // An offer with the costs left blank.
    await page.goto(`${base}/console/deals?open=20000000-0000-4000-8000-00000000000a`);
    const offer = page.locator("details[open] form", { has: page.getByPlaceholder("Your est. costs") });
    await offer.getByPlaceholder("Buyer or label").fill("Blank costs"); await offer.getByPlaceholder("Price", { exact: true }).fill("400,000"); await offer.getByRole("button", { name: "Add offer" }).click();
    await page.getByText("No net shown").first().waitFor({ timeout: 10000 }).catch(() => undefined);
    const [o] = await rows("select est_costs, net_to_seller from offers where label = 'Blank costs'");
    check("blank selling costs stay blank and give no net", o && o.est_costs === null && o.net_to_seller === null, JSON.stringify(o));
  } catch (e) { check("ran to the end", false, e.stack); } finally {
    await browser.close();
    // Back to the usual crowd, so the speed list that follows isn't about these.
    await db.query("delete from contacts where name like 'Sample: Lender %'"); await db.query("update contacts set type = 'Sphere', household = null where name like 'Sample: Person %'");
  }
  return res;
}
