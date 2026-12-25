// Checks which texts count as STOP and YES, and which numbers a stranger can have us text:
//   node --experimental-strip-types scripts/check-texting.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
const src = new URL("../src/", import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => (spec.startsWith("@/") ? next(pathToFileURL(new URL(spec.slice(2) + ".ts", src).pathname).href, ctx) : next(spec, ctx)) });
const { isStart, isStop } = await import("../src/lib/texting.ts");
const { isUsNumber } = await import("../src/lib/us-phone.ts");
const { mapProperty } = await import("../src/lib/mls.ts");

for (const x of ["STOP", "stop", " Stop. ", "Stop!", "stop\n", "Unsubscribe.", "OPTOUT", "revoke"]) assert.ok(isStop(x), x);
for (const x of ["Stop please", "stop by at 5?", "Don't stop", "", null, "."]) assert.ok(!isStop(x), String(x));
for (const x of ["YES", "yes ", "Start", "unstop"]) assert.ok(isStart(x), x);
for (const x of ["Yes!", "yes please", "", null]) assert.ok(!isStart(x), String(x));

for (const x of ["+12567835077", "+12052341234", "+17872341234", "+19382341234"]) assert.ok(isUsNumber(x), x);
// Jamaica, Dominican Republic, Bahamas, Canada, 900, 976, 700, toll-free, personal numbers, not real
for (const x of ["+18762341234", "+16582341234", "+18092341234", "+12422341234", "+14162341234", "+19002341234", "+19762341234", "+17002341234", "+18002341234", "+18882341234", "+15002341234", "+15222341234",
  "+12912341234", "+13712341234", "+19112341234", "+12565551234", "+447911123456", "2567835077", "", null]) assert.ok(!isUsNumber(x), String(x));

// What an MLS sends for agents only is never kept, private photos included.
const { row, mediaRows } = mapProperty({ ListingKey: "K", PrivateRemarks: "lockbox 4471", ShowingInstructions: "call first", InternetAddressDisplayYN: false,
  Media: [{ MediaURL: "https://x.invalid/1.jpg", Order: 1 }, { MediaURL: "https://x.invalid/2.jpg", Permission: ["Private"] }, { MediaURL: "https://x.invalid/3.jpg", Permission: "Agent Only" }, { MediaURL: "https://x.invalid/4.jpg", Permission: ["Public"] }] });
assert.ok(!/lockbox|call first/.test(JSON.stringify(row)) && !("raw" in row));
assert.deepEqual(mediaRows.map((m) => m.media_url), ["https://x.invalid/4.jpg", "https://x.invalid/1.jpg"]);
console.log("Texting words, US numbers and the MLS record: all good.");
