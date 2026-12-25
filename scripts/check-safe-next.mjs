// Checks where a sign-in link may send someone: node --experimental-strip-types scripts/check-safe-next.mjs
// Every trick has to land on this site, read the way a browser reads the redirect.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
const { safeNext } = await import("../src/lib/safe-next.ts");
const SITE = "https://portal.example";

for (const p of ["/", "/deal", "/deal?tab=docs&deal=1", "/homes/SAMPLE-1002", "/homes?area=Madison%2C%20AL#top", "/homes/a%2Fb", "/welcome"]) assert.equal(safeNext(p), p);

const evil = "evil.example";
const tricks = [
  `//${evil}`, `///${evil}`, `/\\${evil}`, `\\/${evil}`, `\\\\${evil}`, `/\\/${evil}`, `/\t/${evil}`, `/\n/${evil}`, `/\r\n/${evil}`, `\t//${evil}`, ` //${evil}`, `/\u0000/${evil}`,
  `/%5C${evil}`, `/%5c%5c${evil}`, `/%2F${evil}`, `/%2f%2f${evil}`, `/.//${evil}`, `/..//${evil}`, `/deal/..//${evil}`, `/./\\${evil}`, `/deal/../%5C${evil}`, `/%2e//${evil}`,
  `https://${evil}`, `http:${evil}`, `https:/${evil}`, "javascript:alert(1)", "/\tjavascript:alert(1)\\", "data:text/html,x", `@${evil}`, `.${evil}`, evil, "", "deal",
];
for (const t of [...tricks, null, undefined, 5, {}, ["/deal"], "/" + "a".repeat(3000)]) {
  const got = safeNext(t, "/homes");
  assert.equal(new URL(got, SITE).origin, SITE, `${JSON.stringify(t)} went to ${got}`);
  assert.equal(got, "/homes", `${JSON.stringify(t)} became ${got}`);
  // A redirect may be decoded once more on the way.
  assert.equal(new URL(decodeURIComponent(got), SITE).origin, SITE);
}

// The old hand-made test must not come back anywhere.
const files = readdirSync("src", { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f) && !f.startsWith("dev-preview"));
const old = files.filter((f) => /startsWith\("\/\/"\)/.test(readFileSync(`src/${f}`, "utf8")));
assert.deepEqual(old, [], "use safeNext from src/lib/safe-next.ts");
console.log(`Safe next page: ${tricks.length} tricks turned away.`);
