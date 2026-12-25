// Rules the database keeps by itself (migration 0036): withheld addresses, clean client logins, caps on
// codes, STOP and YES on a shared phone, and housekeeping. Same throwaway database as isolation.mjs.
import { as } from "./db.mjs";
import { PEOPLE } from "./isolation.mjs";

export async function rules(db) {
  const out = [];
  const check = (name, ok, detail = "") => out.push({ name, ok: !!ok, detail: ok ? "" : String(detail) });
  const one = async (sql, args) => (await db.query(sql, args)).rows[0];
  const ZACK = { id: "00000000-0000-4000-8000-000000000001", role: "authenticated" }, SERVER = { role: "service_role" };
  const rpc = async (who, sql, args) => (await as(db, who, (t) => t.query(`select ${sql} v`, args))).rows[0].v;

  // Listings, the way the importer saves them: withheld from the start, then a price change, then shown.
  const LIST = `insert into listings (listing_key, listing_id, standard_status, city, unparsed_address, street_number, street_name, latitude, longitude, internet_address_display_yn, public_remarks, primary_photo_url, raw)
    values ('R1','77001','Active','Madison',$1,$2,$3,$4,-86.7,$5,'Welcome to 12 W. Quiet Oak Dr, a gem.','https://x.invalid/12-quiet-oak-dr.jpg','{"PrivateRemarks":"x"}')
    on conflict (listing_key) do update set unparsed_address = excluded.unparsed_address, street_number = excluded.street_number, street_name = excluded.street_name, latitude = excluded.latitude,
      internet_address_display_yn = excluded.internet_address_display_yn, public_remarks = excluded.public_remarks, primary_photo_url = excluded.primary_photo_url, raw = excluded.raw`;
  const full = ["12 W Quiet Oak Dr", "12", "Quiet Oak", 34.7];
  for (const round of ["first import", "next import"]) {
    await db.query(LIST, [...full, false]);
    await db.query("insert into listing_media (media_key, listing_key, media_url, short_description) values ('m1' || $1, 'R1', 'https://x.invalid/12_Quiet%20Oak_1.jpg', 'x'), ('m2' || $1, 'R1', 'https://x.invalid/a1.jpg', 'Front of 12 Quiet Oak Drive')", [round]);
    const j = (await one("select (select to_jsonb(l)::text from listings l where listing_key = 'R1') || (select jsonb_agg(m)::text from listing_media m where listing_key = 'R1') j")).j;
    check(`a withheld home keeps no address, map spot, giveaway photo or agent notes (${round})`, !/quiet|34\.7|-86\.7|PrivateRemarks/i.test(j) && /a1\.jpg/.test(j) && /Madison/.test(j), j);
  }
  await db.query("update listings set list_price = 5 where listing_key = 'R1'");
  const seen = await as(db, ZACK, (t) => t.query("select unparsed_address a, latitude y from listing_private where listing_key = 'R1'"));
  check("Zack can still look up a withheld address", seen.rows[0]?.a === full[0] && seen.rows[0]?.y === full[3], JSON.stringify(seen.rows));
  await db.query("update listings set internet_address_display_yn = true where listing_key = 'R1'");
  check("the address comes back when the seller shows it again", (await one("select unparsed_address a from listings where listing_key = 'R1'")).a === full[0]);
  check("a saved withheld home still has its street in Zack's Buyers list", /44 Secret Withheld Way/.test((await one("select address a from buyer_homes where listing_key = 'SAMPLE-WITHHELD'"))?.a));
  check("a question about a withheld home gives its MLS number, not its street", (await one("select address a from home_questions where listing_key = 'SAMPLE-WITHHELD'"))?.a === "Address withheld (MLS 9900001), Huntsville");

  // Someone registers a client's email with their own password, then the client is linked to that login.
  const login = async (id) => ({ pw: (await one("select encrypted_password p from auth.users where id = $1", [id])).p, sessions: (await one("select count(*)::int n from auth.sessions where user_id = $1", [id])).n });
  const [c1, c2] = (await db.query("insert into contacts (name) values ('Sample: Link One'), ('Sample: Link Two') returning id")).rows.map((r) => r.id);
  const stranger = async (id) => { await db.query("insert into auth.users (id, email, encrypted_password, email_confirmed_at) values ($1::uuid, $1::text || '@verify.invalid', 'their-own', now()) on conflict (id) do update set encrypted_password = 'their-own'", [id]); await db.query("insert into auth.sessions (id, user_id) values ($1, $1) on conflict do nothing", [id]); };
  const u = "00000000-0000-4000-8000-0000000000e1", v = "00000000-0000-4000-8000-0000000000e2", w = "00000000-0000-4000-8000-0000000000e3";
  await stranger(u); await db.query("insert into profiles (id, role, contact_id) values ($1, 'client', $2)", [u, c1]);
  let l = await login(u); check("linking a login to a client clears a password set before, and signs out old devices", l.pw === "" && l.sessions === 0, JSON.stringify(l));
  await stranger(u); await db.query("insert into profiles (id, role, contact_id) values ($1, 'client', $2) on conflict (id) do update set contact_id = excluded.contact_id, role = excluded.role", [u, c1]);
  l = await login(u); check("inviting the same client again leaves their login alone", l.pw === "their-own" && l.sessions === 1, JSON.stringify(l));
  await db.query("update profiles set contact_id = $2 where id = $1", [u, c2]);
  l = await login(u); check("moving a login to another client clears it too", l.pw === "" && l.sessions === 0, JSON.stringify(l));
  await stranger(ZACK.id); await db.query("update profiles set contact_id = $2 where id = $1", [ZACK.id, c1]); await db.query("update profiles set contact_id = null where id = $1", [ZACK.id]);
  l = await login(ZACK.id); check("Zack's own login is never touched", l.pw === "their-own" && l.sessions === 1, JSON.stringify(l));
  // Someone making their own account: signed in by the code they just typed, or by a password they set.
  const claim = async (id, method) => {
    await stranger(id); await db.query("insert into auth.sessions (user_id) values ($1)", [id]);
    await db.transaction(async (t) => { await t.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: "authenticated", session_id: id, amr: [{ method, timestamp: 1 }] })]); await t.exec("set local role authenticated"); await t.query("select claim_self_signup('Sample: Self', 'buying')"); });
    return login(id);
  };
  l = await claim(v, "otp"); check("someone making their own account stays signed in on that device only", l.pw === "" && l.sessions === 1, JSON.stringify(l));
  l = await claim(w, "password"); check("but not if they got in with a password", l.pw === "" && l.sessions === 0, JSON.stringify(l));

  // Caps: strangers calling the database directly can't use up what the site itself needs.
  const gate = (who, fn, ch, hash, src = null) => rpc(who, `${fn}($1, $2, $3)`, [ch, hash, src]);
  let n = 0; for (let i = 0; i < 40; i++) if (await gate({ role: "anon" }, "signup_gate", "phone", `made-up-${i}`)) n++;
  check("sign-up texts stop at 20 an hour", n === 20, n);
  check("made-up calls don't use up the site's own cap", await gate(SERVER, "signup_gate", "phone", "real-person") === true);
  n = 0; for (let i = 0; i < 8; i++) if (await gate(SERVER, "sign_in_gate", "phone", "same-number")) n++;
  check("sign-in codes stop at 5 an hour for one number", n === 5, n);
  n = 0; for (let i = 0; i < 35; i++) if (await gate(SERVER, "sign_in_gate", "email", `someone-${i}`, "one-sender")) n++;
  check("sign-in codes stop at 30 an hour for one sender", n === 30, n);
  check("signing in and signing up are counted apart", await gate(SERVER, "signup_gate", "phone", "same-number") === true);
  const connect = (who, i) => rpc(who, "submit_connect_request($1, null, $2, 'buying', null)", [`Sample: Flood ${i}`, `flood-${who.role}-${i}@verify.invalid`]);
  for (let i = 0; i < 30; i++) await connect({ role: "anon" }, i);
  await connect(SERVER, 1);
  const got = await one("select count(*) filter (where not by_server)::int anon, count(*) filter (where by_server)::int server from connect_requests where name like 'Sample: Flood%'");
  check("a flood of made-up requests leaves room for a real one", got.anon < 25 && got.server === 1, JSON.stringify(got));

  // A household on one phone.
  const NUM = "+12562220147";
  await db.query("insert into contacts (name, phone, sms_opted_in_at, updated_at) values ('Hana House', '(256) 222-0147', now(), now() - interval '1 day'), ('Hal House', '1-256-222-0147', null, now()), ('Next Number', '256-222-0148', now(), now())");
  const on = async () => (await db.query("select name from contacts where phone like '%222%014%' and sms_opted_in_at is not null and sms_opted_out_at is null order by name")).rows.map((r) => r.name.split(" ")[0]).join(" ");
  await rpc(SERVER, "text_stop($1)", [NUM]);
  const off = (await db.query("select name from contacts where sms_opted_out_at is not null and phone like '%222%014%' order by name")).rows.map((r) => r.name.split(" ")[0]).join(" ");
  check("STOP opts out everyone on that number and nobody else", off === "Hal Hana" && await on() === "Next", `${off} / ${await on()}`);
  await rpc(SERVER, "text_start($1)", [NUM]);
  check("START brings back only whoever had agreed before", await on() === "Hana Next", await on());
  await rpc(SERVER, "text_stop($1)", [NUM]);
  await as(db, { role: "anon" }, (t) => t.query("insert into sms_signups (name, phone, consent_text) values ('Hal House', $1, 'I agree to get texts from Zack.')", [NUM]));
  check("a web sign-up alone opts nobody in", await on() === "Next", await on());
  const who = await rpc(SERVER, "text_start($1)", [NUM]);
  check("YES opts in the person who signed up, not the rest of the household", await on() === "Hal Next" && (await one("select name from contacts where id = $1", [who])).name === "Hal House", await on());
  check("a YES from a number nobody knows opts in nobody", await rpc(SERVER, "text_start('+12562220199')") === null && await rpc(SERVER, "text_stop('+442562220147')") === 0);
  for (const fn of ["text_stop", "text_start", "contact_on_phone"]) check(`a client can't call ${fn}`, await rpc({ id: PEOPLE.Ben.id, role: "authenticated" }, `${fn}('${NUM}')`).then(() => false, () => true));

  // Housekeeping, asked of the catalog so tomorrow's tables and functions are covered.
  const open = (await db.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace and prorettype = 'trigger'::regtype
    and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute'))`)).rows;
  check("functions that only triggers use can't be called", !open.length, open.map((r) => r.proname).join(", "));
  const slow = (await db.query(`select conrelid::regclass::text || ' (' || (select string_agg(attname, ', ') from pg_attribute where attrelid = conrelid and attnum = any(conkey)) || ')' f from pg_constraint k
    where contype = 'f' and connamespace = 'public'::regnamespace and not exists (select 1 from pg_index i where i.indrelid = k.conrelid and i.indpred is null and (i.indkey::int2[])[0:cardinality(k.conkey) - 1] @> k.conkey)`)).rows;
  check("every link between tables has an index", !slow.length, slow.map((r) => r.f).join(", "));
  return out;
}
