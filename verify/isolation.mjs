// Can one person ever get at another's data? Asked of the database itself, table by table and
// function by function, so a table added tomorrow is covered without anyone remembering to add it.
// It runs only against the made-up, in-memory database from db.mjs, and every change is undone.
import { as, openDb } from "./db.mjs";

const D = (x) => `20000000-0000-4000-8000-0000000000${x}`;
const C = (x) => `10000000-0000-4000-8000-0000000000${x}`;
const U = (x) => `00000000-0000-4000-8000-0000000000${x}`;
export const PEOPLE = {
  // may: the markers this person is allowed to come across
  Ann: { id: U("0a"), contact: C("0a"), deal: D("0a"), may: ["ZQ-ANN"] },
  Al: { id: U("1a"), contact: C("1a"), deal: D("0a"), may: ["ZQ-ANN", "ZQ-AL"] },
  Ben: { id: U("0b"), contact: C("0b"), deal: D("0b"), may: ["ZQ-BEN"] },
  Cam: { id: U("0c"), contact: C("0c"), deal: D("0c"), may: ["ZQ-CAM"] },
  Dee: { id: U("0d"), contact: C("0d"), deal: null, may: ["ZQ-DEE"] },
  "A sign-in with no client behind it": { id: U("ff"), contact: null, deal: null, may: [] },
};
// The only tables a client may change, and only their own rows. A new entry here is a decision to
// make on purpose (docs/SECURITY.md), not a way to quiet this check.
const CLIENT_WRITES = new Set(["listing_reactions", "saved_searches", "home_search_state", "home_pictures"]);
export const leaks = (text, may) => [...new Set(String(text).match(/ZQ-[A-Z]+/g) ?? [])].filter((m) => !may.includes(m));

export async function isolation(db) {
  const out = [];
  const check = (name, ok, detail = "") => out.push({ name, ok: !!ok, detail: ok ? "" : detail });
  const all = async (sql, args) => (await db.query(sql, args)).rows;
  const tables = (await all("select relname t from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','v','m') order by 1")).map((r) => r.t);
  await db.query("insert into auth.users (id, email) values ($1, 'nobody@verify.invalid') on conflict do nothing", [U("ff")]);

  const off = await all("select relname t from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
  check("every table has access rules switched on", !off.length, off.map((r) => r.t).join(", "));
  const pub = await all("select id from storage.buckets where public");
  check("no file folder is public", !pub.length, pub.map((r) => r.id).join(", "));
  const views = await all("select relname t from pg_class where relnamespace = 'public'::regnamespace and relkind = 'v' and not coalesce(reloptions::text ilike '%security_invoker=%', false)");
  check("no view goes around the access rules", !views.length, views.map((r) => r.t).join(", "));

  const attempt = async (who, sql, args) => {
    try { return { rows: (await as(db, who, (t) => t.query(sql, args))).rows }; } catch (e) { return { denied: e.message }; }
  };
  // How many rows a change would touch. The transaction is always undone.
  const wouldTouch = async (who, sql) => {
    let n = 0;
    try {
      await as(db, who, async (t) => { n = (await t.query(sql)).affectedRows ?? 0; throw new Error("undo"); });
    } catch (e) { if (e.message !== "undo") return 0; }
    return n;
  };

  for (const [name, p] of Object.entries(PEOPLE)) {
    const me = { id: p.id, role: "authenticated" };
    const seen = [], changed = [], removed = [];
    for (const t of tables) {
      const r = await attempt(me, `select to_jsonb(x)::text j from public."${t}" x`);
      const text = (r.rows ?? []).map((x) => x.j).join(" "), bad = leaks(text, p.may);
      if (/Secret Withheld/i.test(text)) bad.push("the address a seller keeps offline");
      if (bad.length) seen.push(`${t}: ${bad.join(" ")}`);
      const col = (await all("select attname c from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped and attgenerated = '' and attidentity = '' order by attnum limit 1", [`public.${t}`]))[0].c;
      const own = CLIENT_WRITES.has(t) && p.contact ? (await all(`select count(*)::int n from public."${t}" where contact_id = $1`, [p.contact]))[0].n : 0;
      const u = await wouldTouch(me, `update public."${t}" set "${col}" = "${col}"`);
      if (u > own) changed.push(`${t}: ${u} rows, ${own} their own`);
      const d = await wouldTouch(me, `delete from public."${t}"`);
      if (d > own) removed.push(`${t}: ${d} rows, ${own} their own`);
    }
    check(`${name}: sees nothing of anyone else's in ${tables.length} tables`, !seen.length, seen.join("; "));
    check(`${name}: can't change anyone else's rows`, !changed.length, changed.join("; "));
    check(`${name}: can't delete anyone else's rows`, !removed.length, removed.join("; "));
    const files = (await attempt(me, "select name from storage.objects")).rows ?? [];
    const mine = files.filter((f) => (p.deal && f.name.startsWith(p.deal) && !f.name.endsWith("/h.pdf")) || (p.contact && f.name.startsWith(p.contact)));
    check(`${name}: can open only their own files`, mine.length === files.length, files.map((f) => f.name).join(", "));
  }

  // Joining someone else's deal, or becoming the agent, would undo everything above.
  const ben = { id: PEOPLE.Ben.id, role: "authenticated" };
  const tricks = {
    "join another deal": `insert into deal_clients values ('${D("0a")}', '${C("0b")}')`,
    "make themselves the agent": `update profiles set role = 'agent' where id = '${U("0b")}'`,
    "point their sign-in at another contact": `update profiles set contact_id = '${C("0a")}' where id = '${U("0b")}'`,
    "share a hidden paper": "update deal_documents set visible_to_client = true",
    "leave a note as someone else": `insert into home_questions (contact_id, body) values ('${C("0a")}', 'x')`,
    "file a heart as someone else": `insert into listing_reactions (contact_id, listing_key, reaction) values ('${C("0a")}', 'SAMPLE-1006', 'like')`,
    "put a file in another client's folder": `insert into storage.objects (bucket_id, name) values ('home-pictures', '${C("0a")}/x.jpg')`,
    "put a file in a deal's folder": `insert into storage.objects (bucket_id, name) values ('deal-documents', '${D("0a")}/x.pdf')`,
    "read the list of sign-ins": "select * from auth.users",
  };
  for (const [what, sql] of Object.entries(tricks)) {
    let done = false;
    try {
      await as(db, ben, async (t) => { const r = await t.query(sql); done = (r.affectedRows ?? 0) > 0 || r.rows.length > 0; throw new Error("undo"); });
    } catch { /* refused, or undone */ }
    check(`a client can't ${what}`, !done, "it worked");
  }

  // Every function a client can call, called as Ben with every id of Ann's that could fit.
  const fns = (await all(`select proname n, array(select format_type(x, null) from unnest(proargtypes::oid[]) x) at, prorettype::regtype::text rt
    from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' and (has_function_privilege('authenticated', oid, 'execute') or has_function_privilege('anon', oid, 'execute'))
      and not exists (select 1 from pg_depend d where d.objid = pg_proc.oid and d.deptype = 'e')`)).filter((f) => f.rt !== "trigger");
  const theirs = [D("0a"), C("0a"), U("0a"), "30000000-0000-4000-8000-00000000000a", "40000000-0000-4000-8000-000000000001", "40000000-0000-4000-8000-000000000002"];
  const fit = (ty, id) => ({ uuid: id, text: id, integer: 5, bigint: 5, boolean: true, date: "2026-12-24", jsonb: "{}", numeric: 1, "timestamp with time zone": "2026-12-24", "text[]": "{}" })[ty] ?? null;
  const state = async () => (await all(`select (select count(*) from messages) || '/' || (select count(*) from deals) || '/' || (select count(*) from showing_feedback where review = 'shared')
    || '/' || (select md5(string_agg(answers::text, '' order by id)) from client_forms where deal_id = '${D("0a")}') v`))[0].v;
  const before = await state();
  for (const [label, who, may] of [["a client", ben, ["ZQ-BEN"]], ["a visitor", { role: "anon" }, []]]) {
    const told = new Set();
    for (const f of fns) {
      for (const id of [...theirs, "contacts", "auth.users", "sell"]) {
        if (f.at.includes("uuid") && !/^[0-9a-f-]{36}$/.test(id)) continue;
        const args = f.at.map((ty) => { const v = fit(ty, id); return v === null ? null : String(v); });
        const list = args.map((_, i) => `$${i + 1}::text::${f.at[i]}`).join(", ");
        const r = await attempt(who, `select to_jsonb(x)::text j from ${f.n}(${list}) x`, args);
        const bad = leaks((r.rows ?? []).map((x) => x.j).join(" "), may);
        if (bad.length) told.add(`${f.n}: ${bad.join(" ")}`);
      }
    }
    check(`${label} gets nothing of Ann's from ${fns.length} database functions`, !told.size, [...told].join("; "));
  }
  const after = await state();
  check("none of those calls changed Ann's deal, texts or forms", after === before, `${before} became ${after}`);

  const open = [];
  for (const t of tables) {
    const r = await attempt({ role: "anon" }, `select count(*)::int n from public."${t}"`);
    if (r.rows?.[0]?.n) open.push(`${t} (${r.rows[0].n})`);
  }
  check("a visitor who isn't signed in sees no table at all", !open.length, open.join(", "));

  // What a listing service sends for agents only, and addresses sellers keep off the internet.
  const l = (await attempt(ben, "select to_jsonb(l)::text j from listings l where listing_key = 'SAMPLE-WITHHELD'")).rows?.[0]?.j ?? "";
  check("agent-only listing notes never reach a client", !/ZQ-MLS/.test(l), "the feed's private remarks and showing instructions are readable");
  check("an address a seller keeps offline never reaches a client", !/Secret Withheld|34\.7311/.test(l), "the hidden street address is readable");
  return out;
}

// Does this check notice a hole? Opens a few on purpose, in a throwaway database of its own, and
// expects the check above to name each one.
export async function selfTest() {
  const holes = {
    "a rule that lets every client read every step": ["create policy oops on deal_steps for select to authenticated using (true)", /^Ben: sees nothing of anyone else's.*deal_steps: ZQ-ANN/],
    "a rule that lets every client change every offer": ["create policy oops on offers for update to authenticated using (true); create policy oops2 on offers for select to authenticated using (true)", /^Dee: can't change anyone else's rows.*offers: [1-9]\d* rows/],
    "a table with no access rules": ["create table oops_notes (id int primary key, body text); insert into oops_notes values (1, 'ZQ-CAM note')", /^every table has access rules.*oops_notes/],
    "a function that answers anyone": ["create function oops(p uuid) returns setof deals language sql security definer as 'select * from public.deals where id = p'", /^a visitor gets nothing of Ann's.*oops: ZQ-ANN/],
    "an address that isn't kept back": ["alter table listings disable trigger listing_keep_private; update listings set unparsed_address = '44 Secret Withheld Way' where listing_key = 'SAMPLE-WITHHELD'", /^an address a seller keeps offline.*readable/],
  };
  const db = await openDb();
  for (const [sql] of Object.values(holes)) await db.exec(sql);
  const failed = (await isolation(db)).filter((c) => !c.ok).map((c) => `${c.name} ${c.detail}`);
  await db.close();
  return Object.entries(holes).map(([name, [, want]]) => ({ name: `the check notices ${name}`, ok: failed.some((f) => want.test(f)), detail: `it said: ${failed.join(" | ").slice(0, 600) || "nothing"}` }));
}
