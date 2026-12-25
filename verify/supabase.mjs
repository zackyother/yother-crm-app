// A small stand-in for the parts of Supabase the portal uses (data, sign-in, files), over the
// throwaway database in db.mjs. The database does the deciding: every request runs as the signed-in
// person with the project's real access rules. Anything it doesn't know answers 501 with the reason,
// so a gap in this file shows up as a gap and never as a pass.
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { as } from "./db.mjs";

export const CODE = "123456"; // every sign-in code here
const SECRET = "verify-only";
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const sign = (p) => { const h = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(p)}`; return `${h}.${createHmac("sha256", SECRET).update(h).digest("base64url")}`; };
const read = (t) => { try { const [h, p, s] = t.split("."); return createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url") === s ? JSON.parse(Buffer.from(p, "base64url")) : null; } catch { return null; } };
export const tokenFor = (id) => sign({ sub: id, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 });
export const SERVICE = sign({ role: "service_role", exp: 4e9 });
const q = (n) => `"${String(n).replace(/"/g, '""')}"`;
class Unsupported extends Error {}

async function catalog(db) {
  const cols = (await db.query(`select c.relname t, a.attname c, format_type(a.atttypid, a.atttypmod) ty from pg_attribute a join pg_class c on c.oid = a.attrelid
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v') and a.attnum > 0 and not a.attisdropped order by a.attnum`)).rows;
  const tables = {}; for (const r of cols) (tables[r.t] ??= {})[r.c] = r.ty;
  const names = `(select array_agg(attname order by k) from unnest(%) with ordinality u(n, k) join pg_attribute on attrelid = @ and attnum = n)`;
  const fks = (await db.query(`select conrelid::regclass::text t, confrelid::regclass::text f, ${names.replace("%", "conkey").replace("@", "conrelid")}::text[] c, ${names.replace("%", "confkey").replace("@", "confrelid")}::text[] fc,
      exists (select 1 from pg_index i where i.indrelid = conrelid and i.indisunique and i.indpred is null and (select array_agg(x order by x) from unnest(i.indkey::int2[]) x) = (select array_agg(x order by x) from unnest(conkey) x)) one
    from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace`)).rows;
  const pks = Object.fromEntries((await db.query(`select conrelid::regclass::text t, ${names.replace("%", "conkey").replace("@", "conrelid")}::text[] c from pg_constraint where contype = 'p' and connamespace = 'public'::regnamespace`)).rows.map((r) => [r.t, r.c]));
  const fns = Object.fromEntries((await db.query(`select proname n, proretset s, prorettype::regtype::text rt, coalesce(proargnames[1:pronargs], '{}') an, array(select format_type(x, null) from unnest(proargtypes::oid[]) x) at
    from pg_proc where pronamespace = 'public'::regnamespace`)).rows.map((r) => [r.n, r]));
  return { tables, fks, pks, fns };
}

// "a,b,contacts(name),x:deals!inner(id)" -> nodes
function parseSelect(s) {
  let i = 0;
  const list = () => {
    const out = [];
    while (i < s.length && s[i] !== ")") {
      let w = ""; while (i < s.length && !"(),".includes(s[i])) w += s[i++];
      w = w.trim();
      if (s[i] === "(") {
        i++; const children = list(); i++;
        const [alias, target] = w.includes(":") ? w.split(":") : [null, w];
        const [table, ...mods] = target.split("!");
        out.push({ table, alias: alias ?? table, inner: mods.includes("inner"), children });
      } else if (w) {
        if (/->|::|\(/.test(w)) throw new Unsupported(`select ${w}`);
        const [alias, col] = w.includes(":") ? w.split(":") : [w, w];
        out.push({ col, alias });
      }
      if (s[i] === ",") i++;
    }
    return out;
  };
  return list();
}
const splitTop = (s) => { const out = []; let d = 0, quote = false, w = ""; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === "\\" && quote) { w += c + s[++i]; continue; } if (c === '"') quote = !quote; if (!quote && c === "(") d++; if (!quote && c === ")") d--; if (c === "," && !d && !quote) { out.push(w); w = ""; } else w += c; } if (w) out.push(w); return out; };
const unq = (v) => (v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1).replace(/\\(.)/g, "$1") : v);

class Query {
  constructor(cat, table) { this.cat = cat; this.table = table; this.args = []; this.n = 0; if (!cat.tables[table]) throw new Unsupported(`table ${table}`); }
  arg(v) { this.args.push(v); return `$${this.args.length}`; }
  col(table, alias, c) {
    const m = c.match(/^(\w+)(->>?)(\w+)$/);
    if (m && this.cat.tables[table][m[1]]) return [`${alias}.${q(m[1])}${m[2]}'${m[3]}'`, "text"];
    const ty = this.cat.tables[table][c]; if (!ty) { const e = new Error(`column ${table}.${c} does not exist`); e.code = "42703"; throw e; }
    return [`${alias}.${q(c)}`, ty];
  }
  cond(table, alias, c, expr) {
    let not = false; if (expr.startsWith("not.")) { not = true; expr = expr.slice(4); }
    const k = expr.indexOf("."); const op = expr.slice(0, k); const v = expr.slice(k + 1);
    const [e, ty] = this.col(table, alias, c);
    const ops = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };
    let sql;
    if (ops[op]) sql = `${e} ${ops[op]} ${this.arg(unq(v))}::text::${ty}`;
    else if (op === "like" || op === "ilike") sql = `${e}::text ${op} ${this.arg(unq(v).replace(/\*/g, "%"))}::text`;
    else if (op === "is") { if (!["null", "true", "false"].includes(v)) throw new Unsupported(`is.${v}`); sql = `${e} is ${v}`; }
    else if (op === "in") { const vals = splitTop(v.slice(1, -1)).map(unq); sql = vals.length ? `${e} in (${vals.map((x) => `${this.arg(x)}::text::${ty}`).join(",")})` : "false"; }
    else if (op === "cs") sql = `${e} @> ${this.arg(v)}::text::${ty}`;
    else throw new Unsupported(`filter ${op}`);
    return not ? `not (${sql})` : `(${sql})`;
  }
  logic(table, alias, kind, body) {
    const parts = splitTop(body.replace(/^\(|\)$/g, "")).map((p) => {
      const m = p.match(/^(not\.)?(and|or)(\(.*\))$/s); if (m) return `${m[1] ? "not " : ""}${this.logic(table, alias, m[2], m[3])}`;
      const k = p.indexOf("."); return this.cond(table, alias, p.slice(0, k), p.slice(k + 1));
    });
    return `(${parts.join(` ${kind} `)})`;
  }
  rel(parent, child) {
    const up = this.cat.fks.filter((f) => f.t === parent && f.f === child), down = this.cat.fks.filter((f) => f.t === child && f.f === parent);
    if (up.length + down.length !== 1) throw new Unsupported(`join ${parent} to ${child} (${up.length + down.length} ways)`);
    return up.length ? { on: up[0].c.map((c, i) => [c, up[0].fc[i]]), one: true } : { on: down[0].fc.map((c, i) => [c, down[0].c[i]]), one: down[0].one };
  }
  // jsonb for one row, plus the conditions that "!inner" adds to the parent
  row(table, alias, nodes, params, path = "") {
    const pairs = [], must = []; let star = false;
    for (const n of nodes) {
      if (n.col === "*") { star = true; continue; }
      if (n.col) { pairs.push(`'${n.alias}', ${this.col(table, alias, n.col)[0]}`); continue; }
      const a = `r${++this.n}`; const { on, one } = this.rel(table, n.table); const p = `${path}${n.alias}.`;
      const join = on.map(([x, y]) => `${a}.${q(y)} = ${alias}.${q(x)}`).join(" and ");
      const sub = this.row(n.table, a, n.children, params, p);
      const where = [join, ...this.where(n.table, a, params, p), ...sub.must];
      const order = this.order(n.table, a, params.get(`${path}${n.alias}.order`)); const lim = params.get(`${path}${n.alias}.limit`);
      pairs.push(one ? `'${n.alias}', (select ${sub.json} from ${q(n.table)} ${a} where ${where.join(" and ")} limit 1)`
        : `'${n.alias}', (select coalesce(jsonb_agg(z.j), '[]') from (select ${sub.json} j from ${q(n.table)} ${a} where ${where.join(" and ")}${order}${lim ? ` limit ${Number(lim)}` : ""}) z)`);
      if (n.inner) must.push(`exists (select 1 from ${q(n.table)} ${a} where ${where.join(" and ")})`);
    }
    const chunks = []; for (let i = 0; i < pairs.length; i += 40) chunks.push(`jsonb_build_object(${pairs.slice(i, i + 40).join(", ")})`);
    if (star) chunks.unshift(`to_jsonb(${alias})`);
    return { json: chunks.join(" || ") || "'{}'::jsonb", must };
  }
  where(table, alias, params, path = "") {
    const out = [];
    for (const [k, v] of params) {
      if (!k.startsWith(path)) continue; const c = k.slice(path.length);
      if (["select", "order", "limit", "offset", "columns", "on_conflict"].includes(c) || c.includes(".")) { if (c !== "not.or" && c !== "not.and") continue; }
      if (/^(not\.)?(or|and)$/.test(c)) out.push(`${c.startsWith("not.") ? "not " : ""}${this.logic(table, alias, c.replace("not.", ""), v)}`);
      else out.push(this.cond(table, alias, c, v));
    }
    return out;
  }
  order(table, alias, s) {
    if (!s) return "";
    return ` order by ${s.split(",").map((o) => { const [c, ...m] = o.split("."); return `${this.col(table, alias, c)[0]}${m.includes("desc") ? " desc" : ""}${m.includes("nullslast") ? " nulls last" : m.includes("nullsfirst") ? " nulls first" : ""}`; }).join(", ")}`;
  }
}

export async function startSupabase(db, { port = 54399, delay = 0 } = {}) {
  let cat = await catalog(db);
  const state = { broken: null }; // set to a pattern of paths that should fail, to see what a page does then
  const log = []; const codes = new Map(); const gaps = new Set();
  const userRow = async (id) => (await db.query("select * from auth.users where id = $1", [id])).rows[0];
  const userJson = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email ?? "", phone: u.phone ?? "", email_confirmed_at: u.email_confirmed_at, phone_confirmed_at: u.phone_confirmed_at, app_metadata: u.raw_app_meta_data ?? {}, user_metadata: u.raw_user_meta_data ?? {}, identities: [], created_at: u.created_at, updated_at: u.updated_at });
  const session = async (id) => { await db.query("update auth.users set last_sign_in_at = now() where id = $1", [id]); return { access_token: tokenFor(id), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: `r-${id}`, user: userJson(await userRow(id)) }; };

  async function handle(req, url, body) {
    const bearer = (req.headers.authorization ?? "").replace(/^Bearer /, ""); const claims = read(bearer);
    const who = claims ? { id: claims.sub, role: claims.role } : { role: "anon" };
    const path = url.pathname; const json = () => (body.length ? JSON.parse(body.toString()) : {});
    const ok = (data, status = 200, headers = {}) => ({ status, data, headers });
    const bad = (status, code, msg) => ({ status, data: { code, message: msg, msg, error_code: code, details: null, hint: null } });

    if (path.startsWith("/auth/v1")) {
      const p = path.slice(8); const b = ["POST", "PUT"].includes(req.method) ? json() : {};
      if (p === "/token") {
        if (url.searchParams.get("grant_type") === "refresh_token") return ok(await session(b.refresh_token.slice(2)));
        const u = (await db.query("select id from auth.users where (email = $1 or phone = $2) and encrypted_password = $3 and encrypted_password <> ''", [b.email ?? null, b.phone ?? null, b.password ?? ""])).rows[0];
        return u ? ok(await session(u.id)) : bad(400, "invalid_credentials", "Invalid login credentials");
      }
      if (p === "/user") { const u = claims?.sub && await userRow(claims.sub); if (!u) return bad(403, "bad_jwt", "invalid JWT"); if (req.method === "PUT") await db.query("update auth.users set raw_user_meta_data = raw_user_meta_data || $2::jsonb where id = $1", [u.id, JSON.stringify(b.data ?? {})]); return ok(userJson(await userRow(u.id))); }
      if (p === "/logout") return ok(null, 204);
      if (p === "/admin/users" && req.method === "POST") { // the server making a client's login
        if (claims?.role !== "service_role") return bad(403, "not_admin", "User not allowed");
        const u = (await db.query("insert into auth.users (email, phone, email_confirmed_at, phone_confirmed_at, raw_app_meta_data, raw_user_meta_data) values ($1, $2, case when $3 then now() end, case when $4 then now() end, $5::jsonb, $6::jsonb) returning id",
          [b.email ?? null, b.phone?.replace("+", "") ?? null, !!b.email_confirm, !!b.phone_confirm, JSON.stringify(b.app_metadata ?? {}), JSON.stringify(b.user_metadata ?? {})])).rows[0];
        return ok(userJson(await userRow(u.id)));
      }
      const one1 = /^\/admin\/users\/([0-9a-f-]{36})$/.exec(p);
      if (one1 && ["GET", "PUT"].includes(req.method)) { // the server reading or moving a client's login
        if (claims?.role !== "service_role") return bad(403, "not_admin", "User not allowed");
        if (!await userRow(one1[1])) return bad(404, "user_not_found", "User not found");
        if (req.method === "PUT") for (const k of ["email", "phone"]) if (b[k] !== undefined) await db.query(`update auth.users set ${k} = $2 where id = $1`, [one1[1], k === "phone" ? b.phone.replace("+", "") : b.email]);
        return ok(userJson(await userRow(one1[1])));
      }
      if (p === "/otp") {
        const key = b.email ?? String(b.phone).replace("+", ""); let u = (await db.query("select id from auth.users where email = $1 or phone = $1", [key])).rows[0];
        if (!u && b.create_user) u = (await db.query(`insert into auth.users (${b.email ? "email" : "phone"}, raw_user_meta_data) values ($1, $2) returning id`, [key, JSON.stringify(b.data ?? {})])).rows[0];
        if (!u) return bad(422, "otp_disabled", "Signups not allowed for otp"); codes.set(key, u.id); return ok({});
      }
      if (p === "/verify") {
        const key = b.email ?? String(b.phone ?? "").replace("+", ""); const id = codes.get(key);
        if (!id || b.token !== CODE) return bad(403, "otp_expired", "Token has expired or is invalid"); codes.delete(key);
        await db.query(`update auth.users set ${b.email ? "email" : "phone"}_confirmed_at = coalesce(${b.email ? "email" : "phone"}_confirmed_at, now()) where id = $1`, [id]); return ok(await session(id));
      }
      if (p === "/settings" || p === "/health") return ok({});
      throw new Unsupported(`auth ${req.method} ${p}`);
    }

    if (path.startsWith("/storage/v1")) {
      const p = decodeURIComponent(path.slice(11)); let m;
      if ((m = p.match(/^\/object\/sign\/([^/]+)\/(.+)$/)) && req.method === "POST") {
        const r = await as(db, who, (t) => t.query("select 1 from storage.objects where bucket_id = $1 and name = $2", [m[1], m[2]]));
        return r.rows.length ? ok({ signedURL: `/object/sign/${m[1]}/${m[2]}?token=${sign({ url: `${m[1]}/${m[2]}`, exp: 4e9 })}` }) : bad(400, "404", "Object not found");
      }
      if ((m = p.match(/^\/object\/sign\/(.+)$/)) && req.method === "GET") return read(url.searchParams.get("token") ?? "")?.url === m[1] ? { status: 200, raw: Buffer.from(`file:${m[1]}`), headers: { "content-type": "text/plain" } } : bad(400, "400", "Invalid token");
      if ((m = p.match(/^\/object\/([^/]+)\/(.+)$/)) && req.method === "POST") { await as(db, who, (t) => t.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [m[1], m[2]])); return ok({ Key: `${m[1]}/${m[2]}` }); }
      if ((m = p.match(/^\/object\/([^/]+)$/)) && req.method === "DELETE") { const r = await as(db, who, (t) => t.query("delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name", [m[1], json().prefixes])); return ok(r.rows); }
      throw new Unsupported(`files ${req.method} ${p}`);
    }

    if (!path.startsWith("/rest/v1/")) throw new Unsupported(path);
    const name = path.slice(9); const prefer = String(req.headers.prefer ?? ""); const wantsOne = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
    const one = (rows) => (rows.length === 1 ? ok(rows[0]) : bad(406, "PGRST116", `Cannot coerce the result to a single JSON object (${rows.length} rows)`));

    if (name.startsWith("rpc/")) {
      const fn = cat.fns[name.slice(4)]; if (!fn) return bad(404, "PGRST202", `Could not find the function ${name.slice(4)}`);
      const args = req.method === "GET" || req.method === "HEAD" ? Object.fromEntries(url.searchParams) : json(); const keys = Object.keys(args);
      const unknown = keys.find((k) => !fn.an.includes(k)); if (unknown) return bad(404, "PGRST202", `Could not find the function ${fn.n}(${keys})`);
      const from = keys.length ? `jsonb_to_record($1::jsonb) as r(${keys.map((k) => `${q(k)} ${fn.at[fn.an.indexOf(k)]}`).join(", ")})` : "(select 1) r"; const call = `${fn.n}(${keys.map((k) => `${q(k)} => r.${q(k)}`).join(", ")})`;
      const params = keys.length ? [JSON.stringify(args)] : [];
      const rowish = fn.s && (fn.rt === "record" || cat.tables[fn.rt]);
      const r = await as(db, who, (t) => t.query(rowish ? `select coalesce(jsonb_agg(row_to_json(x)::jsonb), '[]') v from ${from}, lateral ${call} x` : fn.s ? `select coalesce(jsonb_agg(to_jsonb(x)), '[]') v from ${from}, lateral ${call} as f(x)` : fn.rt === "void" ? `select (${call})::text v from ${from}` : `select to_jsonb(${call}) v from ${from}`, params));
      if (fn.rt === "void") return ok(null, 204); const v = r.rows[0]?.v ?? null; return wantsOne && Array.isArray(v) ? one(v) : ok(v);
    }

    const qy = new Query(cat, name); const params = url.searchParams; const nodes = parseSelect((params.get("select") ?? "*").replace(/\s+/g, "") || "*");
    if (req.method === "GET" || req.method === "HEAD") {
      const { json: j, must } = qy.row(name, "t", nodes, params); const where = [...qy.where(name, "t", params), ...must]; const w = where.length ? ` where ${where.join(" and ")}` : "";
      const lim = Math.min(params.has("limit") ? Number(params.get("limit")) : 1000, 1000), off = Number(params.get("offset") ?? 0); // Supabase never hands over more than 1,000 rows at once
      const rows = await as(db, who, async (t) => {
        const data = req.method === "HEAD" ? [] : (await t.query(`select ${j} j from ${q(name)} t${w}${qy.order(name, "t", params.get("order"))} limit ${lim} offset ${off}`, qy.args)).rows.map((r) => r.j);
        const total = prefer.includes("count=exact") ? await (async () => { const c = new Query(cat, name); const { json: j2, must: mm } = c.row(name, "t", nodes, params); const ww = [...c.where(name, "t", params), ...mm]; return Number((await t.query(`select count(*) n from (select ${j2} from ${q(name)} t${ww.length ? ` where ${ww.join(" and ")}` : ""}) x`, c.args))?.rows[0].n); })() : null;
        return { data, total };
      });
      if (wantsOne) return one(rows.data);
      return ok(rows.data, 200, { "content-range": `${rows.data.length ? `${off}-${off + rows.data.length - 1}` : "*"}/${rows.total ?? "*"}` });
    }
    const back = prefer.includes("return=representation"); let sql;
    if (req.method === "POST") {
      const input = json(); const list = Array.isArray(input) ? input : [input]; const keys = [...new Set(list.flatMap((r) => Object.keys(r)))];
      for (const k of keys) if (!cat.tables[name][k]) return bad(400, "PGRST204", `Could not find the '${k}' column of '${name}'`);
      const cols = keys.map(q).join(", "); const conflict = params.get("on_conflict")?.split(",") ?? cat.pks[name]; let on = "";
      if (prefer.includes("resolution=ignore")) on = ` on conflict (${conflict.map(q)}) do nothing`;
      if (prefer.includes("resolution=merge")) { const set = keys.filter((k) => !conflict.includes(k)); on = ` on conflict (${conflict.map(q)}) do ${set.length ? `update set ${set.map((k) => `${q(k)} = excluded.${q(k)}`).join(", ")}` : "nothing"}`; }
      const src = `jsonb_to_recordset(${qy.arg(JSON.stringify(list))}::text::jsonb) as r(${keys.map((k) => `${q(k)} ${cat.tables[name][k]}`).join(", ")})`;
      sql = keys.length ? `insert into ${q(name)} (${cols}) select ${cols} from ${src}${on}` : (qy.args.pop(), `insert into ${q(name)} default values`);
    } else {
      const set = req.method === "PATCH" ? json() : null; const keys = set ? Object.keys(set) : [];
      for (const k of keys) if (!cat.tables[name][k]) return bad(400, "PGRST204", `Could not find the '${k}' column of '${name}'`);
      const src = set && ` from jsonb_to_record(${qy.arg(JSON.stringify(set))}::text::jsonb) as r(${keys.map((k) => `${q(k)} ${cat.tables[name][k]}`).join(", ")})`; const where = qy.where(name, q(name), params);
      if (!where.length) return bad(400, "21000", "UPDATE or DELETE requires a WHERE clause");
      sql = set ? `update ${q(name)} set ${keys.map((k) => `${q(k)} = r.${q(k)}`).join(", ")}${src} where ${where.join(" and ")}` : `delete from ${q(name)} where ${where.join(" and ")}`;
    }
    const out = await as(db, who, async (t) => {
      if (!back) { await t.query(sql, qy.args); return null; }
      const { json: j } = qy.row(name, "t", nodes, new URLSearchParams()); return (await t.query(`with t as (${sql} returning ${q(name)}.*) select ${j} j from t`, qy.args)).rows.map((r) => r.j);
    });
    return out ? (wantsOne ? one(out) : ok(out, req.method === "POST" ? 201 : 200)) : ok(null, req.method === "POST" ? 201 : 204);
  }

  const server = createServer((req, res) => {
    const parts = []; req.on("data", (d) => parts.push(d)); req.on("end", async () => {
      const url = new URL(req.url, "http://x"); const cors = { "access-control-allow-origin": req.headers.origin ?? "*", "access-control-allow-headers": "*, authorization, apikey, content-type, x-client-info, prefer, x-supabase-api-version, accept-profile, content-profile, range", "access-control-allow-methods": "*, PATCH, DELETE, PUT", "access-control-expose-headers": "*" };
      if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
      const at = Date.now(); let r;
      try { if (state.broken?.test(url.pathname)) throw Object.assign(new Error("switched off for this check"), { code: "57014" }); if (delay) await new Promise((k) => setTimeout(k, delay)); r = await handle(req, url, Buffer.concat(parts)); } catch (e) {
        if (e instanceof Unsupported) { gaps.add(e.message); r = { status: 501, data: { code: "VERIFY", message: `The stand-in can't do this yet: ${e.message}` } }; }
        else { const st = { "42501": 403, "23505": 409, "23503": 409, P0001: 400, P0002: 400, "42703": 400, "57014": 500 }[e.code] ?? 400; r = { status: st, data: { code: e.code ?? "XX000", message: e.message, details: e.detail ?? null, hint: null } }; if (!e.code) console.error("stand-in", req.method, req.url.slice(0, 200), e); }
      }
      log.push({ at, ms: Date.now() - at, method: req.method, path: url.pathname, query: url.search, status: r.status, error: r.status >= 400 ? r.data?.message : undefined });
      res.writeHead(r.status, { ...cors, "content-type": "application/json", ...r.headers }); res.end(r.raw ?? (r.data === null || r.data === undefined && r.status === 204 ? (r.status === 204 || r.status === 201 ? "" : "null") : JSON.stringify(r.data)));
    });
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return Object.assign(state, { url: `http://127.0.0.1:${port}`, log, gaps, codes, has: (t) => !!cat.tables[t], refresh: async () => { cat = await catalog(db); }, close: () => server.close() });
}
