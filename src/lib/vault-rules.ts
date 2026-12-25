// Rules for filing vault mail (Dotloop shares, and papers Zack emails in himself) into the right deal
// folder. Plain functions with no network, so they can be checked on their own
// (node scripts/check-vault-mail.mjs).

export type DealLite = { id: string; kind: "buy" | "sell" | string; address: string | null; status: string; created_at: string };

const DIRECTIONS: Record<string, string> = { north: "n", south: "s", east: "e", west: "w", n: "n", s: "s", e: "e", w: "w" };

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

// House number plus the first street word, ignoring a direction: "314 West Valley Way" -> "314 valley".
export function addressKey(address: string | null | undefined): string | null {
  if (!address) return null;
  const words = address.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
  const n = words.findIndex((w) => /^\d+[a-z]?$/.test(w));
  if (n < 0) return null;
  const rest = words.slice(n + 1).filter((w, i) => !(i === 0 && DIRECTIONS[w]));
  return rest.length ? `${words[n]} ${rest[0]}` : null;
}

// Deals at the loop's address. Cancelled deals never get files. When there are several deals on the
// same side, the open one wins, then the newest (closed deals still get files: the folder is the
// client's record after closing).
export function matchDeals(loopAddress: string, deals: DealLite[]): DealLite[] {
  const key = addressKey(loopAddress);
  if (!key) return [];
  const same = deals.filter((d) => d.status !== "cancelled" && addressKey(d.address) === key);
  const pick = (kind: string) =>
    same.filter((d) => (kind === "buy" ? d.kind === "buy" : d.kind !== "buy"))
      .sort((a, b) => Number(b.status === "active") - Number(a.status === "active") || b.created_at.localeCompare(a.created_at))[0];
  return [pick("sell"), pick("buy")].filter(Boolean) as DealLite[];
}

// Which side a file belongs to when Zack has both a selling and a buying deal at one address
// (dual agency). Seller paperwork (net sheet, listing agreement) stays on the seller's side, buyer
// paperwork on the buyer's; anything shared by both (contract, addenda, dual agency) goes to both.
export function sideFor(fileName: string): "sell" | "buy" | "both" {
  const n = fileName.toLowerCase();
  if (/dual agency|sales contract|purchase (contract|agreement)|addendum|amendment|counter/.test(n)) return "both";
  if (/\becs\b|net sheet|listing|right to sell|seller'?s? (estimated|ecs|closing|net)/.test(n)) return "sell";
  if (/buyer|buying|pre-?approv|buyer'?s? (estimated|ecs)/.test(n)) return "buy";
  return "both";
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

export function dealsForFile(fileName: string, matched: DealLite[]): DealLite[] {
  if (matched.length < 2) return matched;
  const side = sideFor(fileName);
  return side === "both" ? matched : matched.filter((d) => (side === "buy" ? d.kind === "buy" : d.kind !== "buy"));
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

const SUFFIXES = new Set(("rd road st street ave avenue dr drive ln lane ct court cir circle way blvd boulevard trl trail pl place ter terrace pkwy parkway hwy highway").split(" "));
const plainWords = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// The house number and the whole street name, without a direction or "Lane": "215 Paca Ln, Huntsville"
// -> 215 + "paca"; "106 Birch Falls Drive" -> 106 + "birch falls". Free text needs the whole name.
function streetOf(address: string | null): { number: string; name: string } | null {
  const words = plainWords((address ?? "").split(",")[0]).split(" ");
  const n = words.findIndex((w) => /^\d+[a-z]?$/.test(w));
  if (n < 0) return null;
  let rest = words.slice(n + 1);
  if (rest.length > 1 && DIRECTIONS[rest[0]]) rest = rest.slice(1);
  const end = rest.findIndex((w, i) => i > 0 && SUFFIXES.has(w));
  const name = (end > 0 ? rest.slice(0, end) : rest).join(" ");
  return name ? { number: words[n], name } : null;
}

// Every deal whose property is named in a piece of text, grouped by property.
function propertiesIn(text: string, deals: DealLite[]): Map<string, DealLite[]> {
  const t = ` ${plainWords(text)} `;
  const out = new Map<string, DealLite[]>();
  for (const d of deals) {
    const a = d.status === "cancelled" ? null : streetOf(d.address);
    if (!a || !new RegExp(` ${a.number} (?:(?:${Object.keys(DIRECTIONS).join("|")}) )?${a.name} `).test(t)) continue;
    const key = `${a.number} ${a.name}`;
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

// With a buyer and a seller deal at one address, a paper goes to both only when its name says it's
// shared (contract, addendum). "buyer" or "seller" in the subject settles it; otherwise it waits.
export function dealsForOwnFile(fileName: string, subject: string, matched: DealLite[]): { deals: DealLite[]; why?: string } {
  if (matched.length < 2) return { deals: matched };
  const sub = plainWords(subject), n = ownName(fileName);
  const buyer = /\bbuyers?\b/.test(sub), seller = /\bsellers?\b/.test(sub);
  const side = buyer !== seller ? (buyer ? "buy" : "sell")
    : isSaleContract(n) || /\b(addendum|amendment|counter|dual agency)\b/i.test(n) ? "both"
    : sideFor(n) === "both" ? null : sideFor(n);
  if (!side) return { deals: [], why: "You have the buyer and the seller here. Send it again with buyer or seller in the subject" };
  return { deals: side === "both" ? matched : matched.filter((d) => (side === "buy" ? d.kind === "buy" : d.kind !== "buy")) };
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
export function replaceWithOwn<T extends { label: string; visible_to_client: boolean }>(fileName: string, folder: T[]): { label: string; replaced: T[] } {
  const label = ownName(fileName);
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
