// Rules for filing a Dotloop share into the right deal folder. Plain functions with no network, so
// they can be checked on their own (scripts/check-vault-rules.mjs).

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

// Same paperwork, newer copy: "Financed Sales Contract" matches "financed sales contract".
export function sameDocument(a: string, b: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\(earlier version\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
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

// Gmail adds an Authentication-Results header. Accept the mail only when it proves it really came
// from Dotloop (DKIM or DMARC passed for dotloop.com), so a look-alike sender can't put files in.
export function senderVerified(fromHeader: string, authResults: string[], allowed: string): boolean {
  const addr = (/<([^>]+)>/.exec(fromHeader)?.[1] ?? fromHeader).trim().toLowerCase();
  if (addr !== allowed.toLowerCase()) return false;
  const domain = allowed.split("@")[1].toLowerCase().replace(/\./g, "\\.");
  const ok = new RegExp(`(dkim=pass[^;]*header\\.(i|d)=@?([\\w-]+\\.)*${domain}(?=[\\s;)]|$))|(dmarc=pass[^;]*header\\.from=([\\w-]+\\.)*${domain}(?=[\\s;)]|$))|(spf=pass[^;]*smtp\\.mailfrom=[^;\\s]*@([\\w-]+\\.)*${domain}(?=[\\s;)]|$))`, "i");
  return authResults.some((h) => ok.test(h));
}
