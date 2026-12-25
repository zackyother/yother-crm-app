// A throwaway database in memory: Supabase's basics, then this project's own migrations in order,
// then made-up clients. Nothing here can reach the test site's database or the real one.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

export async function openDb({ seed = true } = {}) {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(readFileSync(join(here, "base.sql"), "utf8"));
  const dir = join(root, "supabase/migrations");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    const sql = readFileSync(join(dir, f), "utf8").replace(/create extension if not exists pg_net[^;]*;/gi, "");
    try { await db.exec(sql); } catch (e) { throw new Error(`Migration ${f} failed: ${e.message}`); }
  }
  if (seed) {
    // The sample listings expect two homes that only the test site has, so they go in first.
    await db.exec(`insert into listings (listing_key, listing_id, source, standard_status, list_price, unparsed_address, city)
      values ('SAMPLE-2000','2000','sample','Active',1,'0 Sample','Huntsville'),('SAMPLE-2001','2001','sample','Active',1,'0 Sample','Huntsville')`);
    await db.exec(readFileSync(join(root, "supabase/seed/staging_sample_listings_v2.sql"), "utf8"));
    await db.exec(readFileSync(join(here, "seed.sql"), "utf8"));
  }
  // From here on the connection belongs to "authenticator", as on Supabase (some functions check
  // session_user), and works as the owner unless a request says otherwise.
  await db.exec("grant postgres to authenticator; set session authorization authenticator; set role postgres;");
  return db;
}

// Runs fn the way Supabase would for this person: same database role, same sign-in, all access rules
// on. Role and sign-in end with the transaction.
export async function as(db, who, fn) {
  const role = who?.role ?? "anon";
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(who?.id ? { sub: who.id, role } : { role })]);
    await tx.exec(`set local role ${role};`);
    return fn(tx);
  });
}
