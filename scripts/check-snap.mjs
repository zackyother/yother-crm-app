// Checks "Snap a home" with made-up homes and pictures: node --experimental-strip-types scripts/check-snap.mjs
// No network, no real data. Proves which homes it offers, when it admits it doesn't know, what the
// phone gives away about where someone is, and that hidden details are cut out of a picture.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
const src = new URL("../src/", import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => (spec.startsWith("@/") ? next(pathToFileURL(new URL(spec.slice(2) + ".ts", src).pathname).href, ctx) : next(spec, ctx)) });
const S = await import("../src/lib/snap.ts");
const { offerFor } = await import("../src/lib/snap-context.ts");
const { SNAP, OFFER, say, who, telOf } = await import("../src/lib/snap-wording.ts");
let n = 0; const ok = (v, m) => { n++; assert.ok(v, m); }; const is = (a, b, m) => { n++; assert.deepEqual(a, b, m); };

// Homes along a street, lots 24 m (about 80 ft) wide
const at = (east, north) => ({ lat: 34.73 + north / 111195, lng: -86.58 + east / (111195 * Math.cos(34.73 * Math.PI / 180)) });
const H = (address, east, north, x = {}) => ({ key: address, address, city: "Huntsville", zip: "35801", price: 3e5, beds: 3, baths: 2, sqft: 1800, acres: .2, land: false, status: "Active", photo: null, ...at(east, north), office: "Other Realty", agent: "Pat Doe", sample: true, ...x });
const street = [H("101 Oak St", 0, 25), H("103 Oak St", 24, 25), H("105 Oak St", 48, 25), H("9 Far Ln", 700, 0), H("1 Gone Rd", 3000, 0)];
const spot = (e, no, acc) => ({ ...at(e, no), acc });
const names = (l) => l.map((h) => h.address);

// ---- Which homes it offers
let r = S.rank(spot(0, 0, 8), street);
is(names(r.here), ["101 Oak St", "103 Oak St", "105 Oak St"]); is(names(r.nearby), ["9 Far Ln"]);
is(S.rank(spot(700, 0, 8), street).here.length, 1);
r = S.rank(spot(400, 400, 8), street); is(r.here, []); ok(r.nearby.length === 3 && !r.rough, "not listed: nearby homes offered instead");
is(S.rank(spot(6000, 6000, 8), street), { here: [], nearby: [], rough: false });
ok(S.rank(spot(0, 0, 1800), street).rough, "a rough area never picks homes"); ok(S.rank({ ...at(0, 0), acc: NaN }, street).rough); ok(S.rank(spot(0, 0, 251), street).rough);
is(S.rank(spot(0, 0, 8), [H("7 No Pin", 0, 0, { lat: null })]).here, []);
is(S.rank(spot(0, 0, 8), []).here, []);

// ---- Location alone vs. location plus the picture's house number: 4,000 tries on the same street.
// The phone is off by up to `acc`, and the listing's map point is off too (back of the lot, or placed along the street).
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), g = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
const tries = { alone: 0, listed: 0, both: 0, all: 0 };
for (let i = 0; i < 4000; i++) {
  const row = Array.from({ length: 9 }, (_, k) => H(`${101 + 2 * k} Oak St`, (k - 4) * 24 + g() * 8, 25 + g() * 8));
  const me = spot((4 - 4) * 24 + g() * 7, g() * 7, 12);       // standing in front of the middle one, 109
  const { here } = S.rank(me, row);
  tries.all++;
  if (here[0]?.address === "109 Oak St") tries.alone++;
  if (here.slice(0, 5).some((h) => h.address === "109 Oak St")) tries.listed++;
  const c = S.compare(here, { number: "109" });
  if (c.says === "agree" && c.list[0].address === "109 Oak St") tries.both++;
}
const pct = (k) => Math.round(100 * tries[k] / tries.all);
console.log(`made-up street, every house listed: closest home is the right one ${pct("alone")}%, right one is in the five shown ${pct("listed")}%, right one first with its house number ${pct("both")}%`);
ok(tries.alone < tries.all * .95, "location alone gets it wrong often enough that it must never pick by itself"); ok(tries.listed > tries.all * .98); ok(tries.both > tries.all * .98);

// ---- The picture and the location together
const here = S.rank(spot(0, 0, 8), street).here;
let c = S.compare(here, { number: "103" }); is(c.says, "agree"); is(c.list[0].address, "103 Oak St"); ok(c.list[0].numberMatch); is(c.list.length, 3, "the others stay reachable");
c = S.compare(here, { number: "412" }); is(c.says, "disagree"); is(names(c.list), names(here)); ok(!c.list.some((h) => h.numberMatch));
is(S.compare(here, null).says, "silent"); is(S.compare(here, { number: null }).says, "silent");
is(S.compare([H("12 Oak St", 0, 0), H("12 Elm St", 20, 0)], { number: "12" }).says, "silent", "same number on two streets: the person picks");
is(S.compare(here, { number: "9" }).says, "disagree", "a match far away never counts"); is(S.compare(here, { number: "10" }).says, "disagree", "10 isn't 101");

// ---- What leaves the phone
const a = S.cellOf(at(300, 300)), b = S.cellOf(at(400, 400)); ok(Number.isInteger(a.la) && Number.isInteger(a.lo)); is(a, b, "two spots 460 ft apart send the same thing");
const box = S.boxOf(a); for (const [e, no] of [[0, 0], [100, 100], [-200, -200]]) { const q = at(e, no), bb = S.boxOf(S.cellOf(q)); ok(q.lat - bb.s >= .01 && bb.n - q.lat >= .01 && q.lng - bb.w >= .01 && bb.e - q.lng >= .01, "at least half a mile of homes on every side"); }
ok(box.n > box.s && S.goodCell(a)); for (const bad of [null, {}, { la: 1.5, lo: 2 }, { la: 99999, lo: 0 }, { la: "1", lo: 2 }]) ok(!S.goodCell(bad));

// ---- Typed addresses
is(S.readTyped("515"), { number: "515", street: null }); is(S.readTyped("515 Magnolia Crest Drive, Huntsville"), { number: "515", street: "Magnolia Crest" });
is(S.readTyped("515 magnolia crest dr."), { number: "515", street: "magnolia crest" }); is(S.readTyped("Whispering Pines"), { number: null, street: "Whispering Pines" });
is(S.readTyped("  "), { number: null, street: null }); is(S.readTyped("12 Way"), { number: "12", street: "Way" }); is(S.readTyped("1%_' or 1=1 --").street?.includes("%") ?? false, false);
is(S.houseNumber("20 Whispering Pines Ct"), "20"); is(S.houseNumber("12B Oak St"), "12"); is(S.houseNumber("Lot 4 Oak St"), null);
is(S.away(40), "Within about 100 ft"); is(S.away(262), "About 250 ft away"); is(S.away(2640), "About 0.5 mi away"); is(S.away(null), null);

// ---- Offer wording fits the home and the client
const w = who({ agent_name: "Sam Lee", brokerage_name: "Best Homes", mls_name: "TestMLS", agent_phone: "205-555-0100" }), set = { agent_name: "Sam Lee", brokerage_name: "Best Homes" };
const L = (x = {}) => ({ listing_key: "k1", address: "5 Elm Ct", agent: "Pat Doe", office: "Other Realty", ...x }), D = (x) => ({ kind: "buy", status: "active", stage: 2, address: "Next home", listing_key: null, ...x });
let o = offerFor(L(), [], set, w, false); is(o.notes, []); is(o.fine.length, 2); ok(!o.theirs);
o = offerFor(L(), [D()], set, w, false); is(o.notes, []); is(o.fine, [say(OFFER.paperwork, w)], "a client with a deal isn't asked about another agent");
o = offerFor(L({ agent: "sam lee " }), [D()], set, w, false); is(o.notes, [say(OFFER.own, w)]);
o = offerFor(L({ office: "Best Homes, LLC" }), [D()], set, w, false); is(o.notes, [say(OFFER.office, w)]);
o = offerFor(L(), [D({ stage: 3, address: "7 Cotton Gin Ct, Huntsville" })], set, w, false); ok(o.notes[0].includes("7 Cotton Gin Ct")); ok(!o.theirs);
ok(offerFor(L(), [D({ stage: 3, address: "5 Elm Ct, Madison" })], set, w, false).theirs, "no offer button on the home they already have under contract"); ok(offerFor(L(), [D({ kind: "sell", stage: 1, listing_key: "k1" })], set, w, false).theirs);
is(offerFor(L(), [D({ stage: 5, status: "closed" })], set, w, false).notes, []); is(offerFor(L(), [D()], set, w, true).fine, []);
is(S.actionWords("Pending").offer, "Backup offer"); ok(S.actionWords("Active Under Contract").backup); is(S.actionWords("Active").tour, "See it inside"); is(S.actionWords("Coming Soon").tour, "Ask when I can see it");
is(telOf(w), "+12055550100");
for (const x of [...Object.values(SNAP), ...Object.values(OFFER).flat()]) { ok(!/Zack|Capstone|ValleyMLS|256-/.test(x), `belongs in settings: ${x}`); ok(!/[—–]/.test(x), `dash: ${x}`); ok(!/\{(?!agent|brokerage|mls|phone|n\}|home)/.test(x), x); }

// ---- Hidden details come out of a picture
const seg = (m, body) => [0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255, ...body], txt = (t) => [...Buffer.from(t)];
const jpg = (...parts) => new Uint8Array([0xff, 0xd8, ...parts.flat(), ...seg(0xda, [1, 1, 0, 0, 63, 0]), 9, 9, 0xff, 0x00, 0xff, 0xd0, 9, 0xff, 0xd9, ...txt("GPS after the end")]);
const jfif = seg(0xe0, txt("JFIF\0")), table = seg(0xdb, txt("table"));
const dirty = jpg(jfif, seg(0xe1, txt("Exif\0\0GPS 34.73,-86.58 iPhone")), seg(0xe1, txt("http://ns.adobe.com/xap/1.0/ GPS")), table, seg(0xfe, txt("GPS note")), seg(0xed, txt("GPS Photoshop")));
const clean = S.cleanJpeg(dirty); ok(Buffer.from(dirty).includes("GPS")); ok(clean && !Buffer.from(clean).includes("GPS")); ok(Buffer.from(clean).includes("JFIF") && Buffer.from(clean).includes("table"));
is([...clean.slice(-2)], [0xff, 0xd9]); is(S.cleanJpeg(clean), clean);
for (const bad of [new Uint8Array(0), new Uint8Array(txt("<svg onload=x>")), new Uint8Array(txt("\x89PNG....")), dirty.slice(0, 20), new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1])]) is(S.cleanJpeg(bad), null);
console.log(`${n} checks passed`);
