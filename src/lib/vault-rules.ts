// Rules for filing vault mail (Dotloop shares, and papers Zack emails in himself) into the right deal
// folder. Plain functions with no network, so they can be checked on their own
// (node scripts/check-vault-mail.mjs).

export type DealLite = { id: string; kind: "buy" | "sell" | string; address: string | null; status: string; created_at: string };

// ---- Which home an address means ----

const DIRECTIONS: Record<string, string> = {
  north: "n", south: "s", east: "e", west: "w", n: "n", s: "s", e: "e", w: "w", ne: "ne", nw: "nw", se: "se", sw: "sw",
  northeast: "ne", northwest: "nw", southeast: "se", southwest: "sw",
};
// One spelling for each word that people shorten.
const LONG: Record<string, string> = {
  rd: "road", st: "street", ave: "avenue", av: "avenue", dr: "drive", ln: "lane", ct: "court", cir: "circle", blvd: "boulevard", trl: "trail", pl: "place",
  ter: "terrace", pkwy: "parkway", hwy: "highway", cv: "cove", xing: "crossing", trce: "trace", pt: "point", sq: "square", bnd: "bend", rdg: "ridge", crk: "creek", hts: "heights", mt: "mount", mtn: "mountain", lp: "loop",
};
const TYPES = new Set("road street avenue drive lane court circle way boulevard trail place terrace parkway highway cove loop".split(" "));
const STATES = new Set("al alabama tn tennessee usa us".split(" "));
const plainWords = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const wordsOf = (s: string) => plainWords(s.replace(/['\u2019]/g, "")).split(" ").filter(Boolean).map((w) => LONG[w] ?? w);

// A direction starting at word i, and how many words it takes ("southwest", "s w").
function directionAt(w: string[], i: number): [string, number] {
  const a = DIRECTIONS[w[i]];
  if (!a) return ["", 0];
  const b = /^[ns]$/.test(a) ? DIRECTIONS[w[i + 1]] : undefined;
  return b && /^[ew]$/.test(b) ? [a + b, 2] : [a, 1];
}

type Home = { number: string; name: string; type: string; dir: string; unit: string; city: string; zip: string };

// "2204 Shannonhouse Rd SW, Huntsville, AL" -> 2204, "shannonhouse", road, sw, "huntsville". Parts the
// address doesn't give stay empty.
function homeOf(address: string | null | undefined): Home | null {
  // A loop's name can carry notes after a dash: "7009 Lost Creek Dr, Huntsville - LISTING - Jordan".
  for (const part of (address ?? "").split(/\s+[-\u2013\u2014|]+\s*|[-\u2013\u2014|]+\s+|[()\n]/)) {
    const unit = /(?:#|\b(?:apt|apartment|unit|suite|ste)\b\.?)\s*#?\s*([a-z0-9]+)/i.exec(part);
    const places = (unit ? part.replace(unit[0], " ") : part).split(",").map(wordsOf);
    for (const [k, all] of places.entries()) {
      const n = all.findIndex((x, i) => /^\d+[a-z]?$/.test(x) && /[a-z]/.test(all[i + 1] ?? ""));
      if (n < 0) continue;
      let w = all.slice(n + 1);
      const [lead, took] = directionAt(w, 0);
      // "12 North St" is a street called North.
      let dir = took && w.length > took && !TYPES.has(w[took]) ? lead : "";
      if (dir) w = w.slice(took);
      let end = w.findIndex((x, i) => i > 0 && TYPES.has(x));
      while (end > 0 && TYPES.has(w[end + 1])) end++;
      // "12 Fox Trail Ridge Dr": the kind of street is the last word before the comma.
      const last = w.length - 1 - (directionAt(w, w.length - 1)[1] ? 1 : 0);
      if (end > 0 && last > end && TYPES.has(w[last])) end = last;
      let name: string[], type = "", rest: string[] = [];
      if (end > 0 && /^\d{1,4}$/.test(w[end + 1] ?? "")) { name = w.slice(0, end + 2); rest = w.slice(end + 2); } // County Road 222
      else if (end > 0) { name = w.slice(0, end); type = w[end]; rest = w.slice(end + 1); }
      else { const stop = w.findIndex((x, i) => i > 0 && !!directionAt(w, i)[1]); name = stop > 0 ? w.slice(0, stop) : w; rest = stop > 0 ? w.slice(stop) : []; }
      const [after, used] = directionAt(rest, 0);
      dir = [dir, after].filter(Boolean).sort().join("/"); rest = rest.slice(used);
      // The town: straight after the street when a state or ZIP follows it, or the next words after a comma.
      const upTo = (x: string[]) => { const i = x.findIndex((y) => STATES.has(y) || /^\d/.test(y)); return i < 0 ? { town: x, stopped: false } : { town: x.slice(0, i), stopped: true }; };
      const later = places.slice(k + 1).filter((x) => x.length);
      const here = upTo(rest);
      const city = here.town.length && (here.stopped || (later[0] && !upTo(later[0]).town.length)) ? here.town : later.map((x) => upTo(x).town).find((x) => x.length) ?? [];
      const zip = [...rest, ...later.flat()].find((x) => /^\d{5}$/.test(x)) ?? "";
      return { number: all[n], name: name.join(" "), type, dir, unit: unit?.[1].toLowerCase() ?? "", city: city.join(""), zip };
    }
  }
  return null;
}

// Two addresses for one home? A different house number, street, kind of street, direction, unit or town
// means no. "maybe" = nothing disagrees, but one of them leaves something out. The same ZIP settles a
// town that goes by two names.
function sameHome(a: Home, b: Home): "yes" | "maybe" | "no" {
  if (a.number !== b.number || a.name !== b.name || a.unit !== b.unit) return "no";
  const pairs = [[a.type, b.type], [a.dir, b.dir], a.zip && a.zip === b.zip ? ["", ""] : [a.city, b.city]];
  if (pairs.some(([x, y]) => x && y && x !== y)) return "no";
  return pairs.every(([x, y]) => x === y) ? "yes" : "maybe";
}
const clash = (homes: Home[]) => homes.some((a, i) => homes.slice(i + 1).some((b) => sameHome(a, b) === "no"));

// "Please review 3 documents for 314 W Valley Way, Huntsville AL 35811" -> "314 W Valley Way, Huntsville AL 35811"
export function loopAddressFromSubject(subject: string): string | null {
  const m = /\bdocuments?\s+for\s+(?:loop:\s*)?(.+)$/i.exec(subject.trim());
  return m ? m[1].trim() : null;
}

// A one-document share has no address in its subject ("Please review Financed Sales Contract"),
// so the loop comes from the email text: "Zack has shared a document with you for loop:
// 109 Cotton Seed Court, New Market, AL, USA".
export function loopAddressFromBody(text: string): string | null {
  const m = /for\s+loop:\s*\n?\s*([^\n"|]+)/i.exec(text) ?? /\bIN LOOP\s*[\n| ]*([0-9][^\n"|]+)/.exec(text);
  const a = m?.[1].trim();
  return a && /\d/.test(a) ? a : null;
}

// Same paperwork, newer copy: "Financed Sales Contract" matches "financed sales contract", and
// "Financed Sales Contract (signed)".
export function sameDocument(a: string, b: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\((earlier version|signed)\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  return norm(a) === norm(b);
}

// House number and street name, for telling whether two addresses are likely the same place: "314 West
// Valley Way, Huntsville" -> "314 valley". Filing goes by matchLoop, which looks at the whole address.
export function addressKey(address: string | null | undefined): string | null {
  const h = homeOf(address);
  return h && `${h.number} ${h.name}`;
}

// Deals at the loop's address. Cancelled deals never get files. When there are several deals on the
// same side, the open one wins, then the newest (closed deals still get files: the folder is the
// client's record after closing). When the address isn't clearly one home, nothing is picked and `why`
// says so.
export function matchLoop(loopAddress: string, deals: DealLite[]): { deals: DealLite[]; why?: string } {
  const loop = homeOf(loopAddress);
  if (!loop) return { deals: [], why: "The Dotloop name has no street address in it" };
  const open = deals.filter((d) => d.status !== "cancelled").flatMap((d) => { const home = homeOf(d.address); return home ? [{ d, home, same: sameHome(loop, home) }] : []; });
  let fits = open.filter((x) => x.same !== "no");
  if (clash(fits.map((x) => x.home))) fits = fits.filter((x) => x.same === "yes");
  if (!fits.length) {
    if (open.some((x) => x.same !== "no")) return { deals: [], why: "More than one of your deals could be this address. Add the missing part of the address (like SW or the town) in Dotloop or on the deal" };
    const near = open.find((x) => x.home.number === loop.number && x.home.name.split(" ")[0] === loop.name.split(" ")[0]);
    return { deals: [], why: near ? `Not quite the same address as your deal at ${near.d.address}. If it's the same home, make the deal's address match and it files by itself` : "No deal at this address yet" };
  }
  const pick = (kind: string) =>
    fits.map((x) => x.d).filter((d) => (kind === "buy" ? d.kind === "buy" : d.kind !== "buy"))
      .sort((a, b) => Number(b.status === "active") - Number(a.status === "active") || b.created_at.localeCompare(a.created_at))[0];
  return { deals: [pick("sell"), pick("buy")].filter(Boolean) as DealLite[] };
}

// Which side a file belongs to when Zack has both a selling and a buying deal at one address
// (dual agency). Papers only one side should see (listing agreement, net sheet, buyer agency,
// pre-approval) stay on that side; papers both sides sign (contract, addenda, counters, dual agency)
// go to both. Null = the name doesn't say, so it waits for Zack; it's never a guess.
export function sideFor(fileName: string): "sell" | "buy" | "both" | null {
  const n = plainWords(fileName.replace(/['\u2019]/g, ""));
  const seller = /\bsellers?\b/.test(n), buyer = /\bbuyers?\b|\bbuying\b/.test(n);
  const sellOnly = /\blisting\b|\bnet sheet\b|\bright to sell\b/.test(n), buyOnly = /\bbuyers? (agency|brokerage|representation)\b|\bpre ?approv|\bpre ?qual|\bproof of funds\b/.test(n);
  if (sellOnly || buyOnly) return sellOnly && !buyer && !buyOnly ? "sell" : buyOnly && !seller && !sellOnly ? "buy" : null;
  if (/\bdual agency\b|\bcounter/.test(n) || isSaleContract(n)) return "both";
  // "Buyer Agreement Addendum" could be either side's own paper, or the contract's.
  if (/\b(contract|addendum|addenda|amendment)\b/.test(n)) return seller || buyer ? null : "both";
  return seller === buyer ? (/\becs\b/.test(n) && !buyer ? "sell" : null) : seller ? "sell" : "buy";
}

export function categoryFor(fileName: string): string {
  const n = fileName.toLowerCase();
  if (/\becs\b|closing|settlement|net sheet|\balta\b|\bcd\b/.test(n)) return "Closing";
  if (/apprais/.test(n)) return "Appraisal";
  if (/survey|plat\b/.test(n)) return "Survey";
  if (/inspection report|home inspection|\bwdo\b|termite|radon/.test(n)) return "Inspection";
  if (/disclos|\badop\b|acknowledg|\back\b|declaration|covenant|\bhoa\b|lead.?based|bylaws/.test(n)) return "Disclosures";
  if (/contract|addendum|agreement|amendment|counter|offer/.test(n)) return "Contract";
  if (/inspect/.test(n)) return "Inspection";
  return "Other";
}

// "Seller ECS.xlsx - #1 (74).pdf" -> "Seller ECS"
export function labelFor(fileName: string): string {
  const label = fileName
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/\.(xlsx?|docx?|pdf)\b.*$/i, "")
    .replace(/\s+-\s+#\d+.*$/, "")
    .replace(/\s+\(\d+\)$/, "")
    .replace(/_+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return (label || fileName).slice(0, 140);
}

// Papers in one email are different papers, even when Dotloop gives them the same name or numbers them:
// "Addendum (1).pdf" and "Addendum (2).pdf" -> "Addendum 1" and "Addendum 2". Without this the second
// would take the place of the first on the client's page.
export function labelsFor(fileNames: string[], one: (fileName: string) => string = labelFor): string[] {
  const base = fileNames.map(one), used: string[] = [];
  return base.map((b, i) => {
    let label = b;
    if (base.some((x, j) => j !== i && sameDocument(x, b))) {
      const n = /#\s*(\d+)|\((\d+)\)/.exec(fileNames[i]);
      const taken = (l: string) => used.some((u) => sameDocument(u, l)) || (!sameDocument(l, b) && base.some((x) => sameDocument(x, l)));
      if (n) label = `${b} ${n[1] ?? n[2]}`;
      for (let k = 2; taken(label); k++) label = `${b} ${k}`;
    }
    used.push(label);
    return label;
  });
}

export const SIDE_NOTE = "You have the buyer and the seller here, and this paper's name doesn't say whose it is";
const onSide = (side: "sell" | "buy" | "both", matched: DealLite[]) => (side === "both" ? matched : matched.filter((d) => (side === "buy" ? d.kind === "buy" : d.kind !== "buy")));
export const isSide = (v: unknown): v is "sell" | "buy" | "both" => v === "sell" || v === "buy" || v === "both";

// `picked` is Zack's own answer on Today for a paper that was waiting.
export function dealsForFile(fileName: string, matched: DealLite[], picked?: unknown): { deals: DealLite[]; why?: string } {
  if (matched.length < 2) return { deals: matched };
  const side = isSide(picked) ? picked : sideFor(fileName);
  return side ? { deals: onSide(side, matched) } : { deals: [], why: SIDE_NOTE };
}

// ShowingTime emails only (src/lib/showing-mail.ts passes just Google's own result). Dotloop papers go
// through dotloopProblem and loopKey below.
export function senderVerified(fromHeader: string, authResults: string[], allowed: string): boolean {
  const addr = (/<([^>]+)>/.exec(fromHeader)?.[1] ?? fromHeader).trim().toLowerCase();
  if (addr !== allowed.toLowerCase()) return false;
  const domain = allowed.split("@")[1].toLowerCase().replace(/\./g, "\\.");
  const ok = new RegExp(`(dkim=pass[^;]*header\\.(i|d)=@?([\\w-]+\\.)*${domain}(?=[\\s;)]|$))|(dmarc=pass[^;]*header\\.from=([\\w-]+\\.)*${domain}(?=[\\s;)]|$))|(spf=pass[^;]*smtp\\.mailfrom=[^;\\s]*@([\\w-]+\\.)*${domain}(?=[\\s;)]|$))`, "i");
  return authResults.some((h) => ok.test(h));
}

const addressesIn = (v: string): string[] => (v.toLowerCase().match(/[^\s<>"(),;:]+@[^\s<>"(),;:]+/g) ?? []);

// What Google itself found when the email arrived. Gmail puts its own result first; anything lower down
// could have been written by the sender. Quoted text and comments go before reading it, since both can
// repeat words the sender chose. If anything odd is left over (a stray quote, slash or bracket, or two
// DMARC results), nothing in it is believed.
function googleResults(auth: string[]): string[][] {
  const top = (auth[0] ?? "").replace(/"(?:\\.|[^"\\])*"/g, "").replace(/\([^()]*\)/g, "");
  if (/["\\()]/.test(top)) return [];
  const [server, ...rest] = top.split(";").map((x) => x.trim().toLowerCase());
  const results = rest.map((r) => r.split(/\s+/));
  return server === "mx.google.com" && results.filter((r) => r[0].startsWith("dmarc=")).length === 1 ? results : [];
}

// Lock 1 on Dotloop papers. Null means the email passed; otherwise the reason, in words for Zack.
//   - Google confirms Dotloop sent it (signature and From line both pass for dotloop.com).
//   - It was sent to the vault, not passed along from someone else's inbox.
//   - Zack's name is on the share. Dotloop writes "Zack Yother (via dotloop)" on it. Anyone can open a
//     Dotloop account under any name, so this alone proves nothing: lock 2 (loopKey) covers that.
export function dotloopProblem(h: { from: string[]; to: string[]; subject: string[]; auth: string[] }, o: { sender: string; vault: string; name: string }): string | null {
  const notDotloop = "Couldn't confirm the email came from Dotloop";
  const m = h.from.length === 1 ? /^\s*"?([^"<>]*?)"?\s*<([^<>\s]+)>\s*$/.exec(h.from[0]) : null;
  if (!m || m[2].toLowerCase() !== o.sender.toLowerCase()) return notDotloop;
  const domain = o.sender.split("@")[1].toLowerCase();
  const signedBy = (f: string) => { const d = /^header\.(?:i=@|d=)(.+)$/.exec(f)?.[1]; return !!d && (d === domain || d.endsWith(`.${domain}`)); };
  const results = googleResults(h.auth);
  if (!results.some((r) => r[0] === "dkim=pass" && r.some(signedBy))) return notDotloop;
  if (!results.some((r) => r[0] === "dmarc=pass" && r.includes(`header.from=${domain}`))) return notDotloop;
  // A second To or Subject line could have been added on the way by whoever passed it along.
  if (h.to.length !== 1 || h.subject.length !== 1 || !addressesIn(h.to[0]).includes(o.vault.toLowerCase())) return "This email wasn't sent to the vault";
  const plain = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  if (plain(m[1]) !== `${plain(o.name)} (via dotloop)`) return "Your name isn't on this Dotloop share";
  return null;
}

// Lock 2: which Dotloop deal (loop) an email is from, read from the number in its links. Dotloop sets
// that number, so a stranger's own loop can't carry the number of one Zack has okayed. If the links are
// missing or name more than one loop, the email stands alone and Zack's OK covers only that email.
export function loopKey(html: string, messageId: string): string {
  const alone = `mail-${messageId}`;
  const text = html.replace(/&amp;/g, "&");
  const ids = new Set<string>();
  for (const [, href] of text.matchAll(/\shref\s*=\s*"([^"]*)"/gi)) {
    let u: URL;
    try { u = new URL(href); } catch { continue; }
    if (u.protocol === "https:" && u.hostname === "www.dotloop.com" && u.pathname.startsWith("/m/invitation/")) ids.add(u.searchParams.getAll("id").join(",") || "?");
  }
  const [only] = ids;
  if (ids.size !== 1 || !/^\d+$/.test(only)) return alone;
  // Any other Dotloop invitation address in the email, link or not, has to say the same number.
  for (const [url] of text.matchAll(/dotloop\.com\/[^\s"'<>]*invitation\/[^\s"'<>]*/gi)) if (/[?&]id=(\d+)(?!\d)/.exec(url)?.[1] !== only) return alone;
  return only;
}

// ---- Papers Zack emails to the vault himself (DocuSign, VA, title company, anything not in Dotloop) ----

// These come from a gmail.com address, which anyone can get, so the check is stricter than Dotloop's:
// one From line naming only Zack's address, the vault itself in To or Cc (Google signs those lines, so
// an email Zack sent someone else can't be passed along to the vault), and Google's own newest result
// showing both the signature (DKIM) and the From line (DMARC) passed for exactly that domain.
export function ownSenderVerified(h: { from: string[]; to: string[]; auth: string[] }, own: string, vault: string): boolean {
  const me = own.toLowerCase();
  if (h.from.length !== 1) return false;
  const from = addressesIn(h.from[0]);
  if (!from.length || from.some((a) => a !== me)) return false;
  if (!h.to.flatMap(addressesIn).includes(vault.toLowerCase())) return false;
  const results = googleResults(h.auth);
  const domain = me.split("@")[1];
  const dkim = results.some((r) => r[0] === "dkim=pass" && r.some((f) => f === `header.i=@${domain}` || f === `header.d=${domain}`));
  const dmarc = results.some((r) => r[0] === "dmarc=pass" && r.includes(`header.from=${domain}`));
  return dkim && dmarc;
}

// Is this home named in a piece of text? The house number and the whole street name have to be there,
// and nothing written next to them (Dr or Ct, NW or SW, "Madison AL") may point to a different home.
function namedIn(t: string[], h: Home): boolean {
  const name = h.name.split(" ");
  return t.some((x, at) => {
    if (x !== h.number) return false;
    const fits = (i: number) => name.every((w, k) => t[i + k] === w);
    const [before, took] = directionAt(t, at + 1);
    const start = took && fits(at + 1 + took) ? at + 1 + took : at + 1;
    if (!fits(start)) return false;
    let i = start + name.length;
    const type = TYPES.has(t[i]) ? t[i++] : "";
    // "215 Paca Creek Rd" isn't 215 Paca Ln.
    if (!type && !directionAt(t, i)[1] && /^[a-z]/.test(t[i] ?? "") && TYPES.has(t[i + 1])) return false;
    const [after, used] = directionAt(t, i);
    i += used;
    const state = t.slice(i, i + 5).findIndex((w, k) => w === "al" || (w === "alabama" && !/^[a-z]/.test(t[i + k + 1] ?? "")));
    const dir = [start > at + 1 ? before : "", after].filter(Boolean).sort().join("/");
    return sameHome({ ...h, type, dir, city: state > 0 ? t.slice(i, i + state).join("") : "", zip: t.slice(i, i + 7).find((w) => /^\d{5}$/.test(w)) ?? "" }, h) !== "no";
  });
}

// Every deal whose property is named in a piece of text, grouped by property.
function propertiesIn(text: string, deals: DealLite[]): Map<string, DealLite[]> {
  const t = wordsOf(text);
  const out = new Map<string, DealLite[]>();
  for (const d of deals) {
    const h = d.status === "cancelled" ? null : homeOf(d.address);
    if (!h || !namedIn(t, h)) continue;
    const key = `${h.number} ${h.name}`;
    out.set(key, [...(out.get(key) ?? []), d]);
  }
  return out;
}

export type OwnMatch = { deals: DealLite[]; address: string | null; why?: string };

// Which property Zack's email is about: the subject first, then the text. It has to name exactly one
// property that has a deal. Anything else waits for him; it's never a guess.
export function matchOwnMail(subject: string, body: string, deals: DealLite[]): OwnMatch {
  let found = propertiesIn(subject, deals);
  if (!found.size) found = propertiesIn(body, deals);
  if (!found.size) return { deals: [], address: null, why: "No deal matches an address in this email" };
  if (found.size > 1) return { deals: [], address: null, why: "This email names more than one property" };
  const all = [...found.values()][0];
  if (clash(all.map((d) => homeOf(d.address)!))) return { deals: [], address: null, why: "More than one of your deals could be this address" };
  const address = all[0].address;
  const picked: DealLite[] = [];
  for (const side of [all.filter((d) => d.kind !== "buy"), all.filter((d) => d.kind === "buy")]) {
    if (!side.length) continue;
    const active = side.filter((d) => d.status === "active");
    const one = active.length ? active : side;
    if (one.length > 1) return { deals: [], address, why: "More than one deal at this address" };
    picked.push(one[0]);
  }
  return { deals: picked, address };
}

// With a buyer and a seller deal at one address, "buyer" or "seller" in the subject settles it. Otherwise
// the paper's own name has to, the same way as Dotloop's (sideFor), or it waits.
export function dealsForOwnFile(fileName: string, subject: string, matched: DealLite[], picked?: unknown): { deals: DealLite[]; why?: string } {
  if (matched.length < 2 || isSide(picked)) return dealsForFile(fileName, matched, picked);
  const sub = plainWords(subject), buyer = /\bbuyers?\b/.test(sub), seller = /\bsellers?\b/.test(sub);
  return buyer !== seller ? { deals: onSide(buyer ? "buy" : "sell", matched) } : dealsForFile(ownName(fileName), matched);
}

// "ExecutedContractPackage-1.7.1.pdf" -> "Executed Contract Package"
export function ownName(fileName: string): string {
  let n = fileName.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_ ]+v?\d+(\.\d+)+$/i, "");
  if (!/[ _]/.test(n)) n = n.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/-+/g, " ");
  return labelFor(n);
}

// The sale contract itself, not an addendum, agency agreement or listing agreement.
export function isSaleContract(name: string): boolean {
  const n = plainWords(name);
  if (/\b(addendum|amendment|counter|agency|listing|disclosures?|repairs?|invoice)\b/.test(n)) return false;
  return /\b(sales? contract|purchase (and sales? )?(agreement|contract)|sales? (and )?purchase|(executed|signed|ratified) (sales? |purchase )?contract|contract package)\b/.test(n);
}
export const isSignedCopy = (name: string) => /\b(executed|signed|ratified)\b/.test(plainWords(name)) && !/\b(not|un) signed\b/.test(plainWords(name));

// Which papers in the folder an emailed one takes the place of, and the name it goes in under. The same
// name replaces the earlier copy, like Dotloop. A signed contract also replaces the one sale contract
// the client sees now, whatever the file is called, and keeps that contract's name plus "(signed)".
export function replaceWithOwn<T extends { label: string; visible_to_client: boolean }>(fileName: string, folder: T[], label = ownName(fileName)): { label: string; replaced: T[] } {
  const same = folder.filter((o) => sameDocument(o.label, label));
  if (isSignedCopy(label) && isSaleContract(label)) {
    const shown = folder.filter((o) => o.visible_to_client && isSaleContract(o.label));
    if (shown.length === 1) {
      const base = shown[0].label.replace(/\s*\((signed|earlier version)\)$/i, "");
      return { label: isSignedCopy(base) ? base : `${base} (signed)`, replaced: [...same.filter((o) => o !== shown[0]), shown[0]] };
    }
  }
  return { label, replaced: same };
}
