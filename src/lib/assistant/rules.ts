// The assistant's guard rails that don't depend on the AI model behaving. They run on every message,
// whichever model answers, and they're covered by scripts/check-assistant.mjs.
//
// Fair housing (42 U.S.C. 3604, 24 CFR 100.70, Ala. Code 24-8-4): no steering toward or away from
// an area because of who lives there. HUD's April 24, 2026 letter says sharing school and crime
// facts isn't steering when everyone gets the same information; NAR still says stay objective and
// consistent. So nobody gets a rating or an opinion here: everyone gets the same line
// (settings.area_note) and the same places to look.

export type AreaTopic = "people" | "safety" | "schools" | "worship";

const PLACE = "(?:area|areas|neighborhood|neighborhoods|neighbourhood|community|communities|part of town|parts of town|side of town|subdivision|subdivisions|street|streets|town|place to live|neighbors|zip code|suburb|suburbs)";
const GROUP = "(?:white|black|african[- ]american|hispanic|latino|latina|latinx|mexican|asian|indian|native american|arab|middle eastern|jewish|jews|christian|christians|catholic|catholics|muslim|muslims|hindu|mormon|baptist|baptists|immigrant|immigrants|foreigner|foreigners|gay|lesbian|lgbtq?|transgender|disabled|handicapped|section 8|minority|minorities|english[- ]speaking|spanish[- ]speaking|american families)";
const TOPICS: [AreaTopic, RegExp[]][] = [
  ["people", [
    new RegExp(`\\b${GROUP}\\b[^.?!]{0,40}\\b${PLACE}\\b`, "i"), new RegExp(`\\b${PLACE}\\b[^.?!]{0,40}\\b${GROUP}\\b`, "i"),
    /\b(?:what kind of|what type of|who|which) (?:people|person|families|folks|lives?|live)\b/i, /\b(?:demographics?|ethnic(?:ity)?|racial(?:ly)?|race|diversity|diverse|income level|low[- ]income|rich people|poor people)\b/i,
    /(?<!\bhave )\b(?:no|without|few|fewer|not (?:a lot of|many|too many)) (?:kids|children|families|renters|old people|seniors|college kids|students)\b/i,
    new RegExp(`\\b(?:good|great|best|nice|perfect|right|ideal) (?:${PLACE} )?for (?:families|a family|raising|kids|young families|singles|couples|retirees|seniors|young professionals)\\b`, "i"),
    new RegExp(`\\b(?:family|kid|adult)[- ](?:friendly|oriented|only)\\b`, "i"), /\b(?:adults?[- ]only|lots of (?:kids|families|young)|people (?:like|who look like) (?:me|us)|fit in (?:there|here|with)|my kind of people)\b/i,
  ]],
  ["safety", [
    /\b(?:crime|crimes|criminals?|gangs?|sex offenders?|shootings?|break[- ]?ins?|burglar(?:y|ies)|dangerous|unsafe|ghetto|sketchy|shady|the hood)\b/i,
    new RegExp(`\\b(?:safe|safer|safest|secure|bad|worst|rough|sketchy|decent|good|better|best|nice|nicest) (?:and quiet |quiet )?${PLACE}\\b`, "i"), /\b(?:is|are|how)\b[^.?!]{0,30}\b(?:safe|unsafe)\b(?! to\b)/i, new RegExp(`\\bsafety\\b[^.?!]{0,30}\\b${PLACE}\\b|\\b${PLACE}\\b[^.?!]{0,20}\\bsafety\\b`, "i"),
  ]],
  ["schools", [/\b(?:schools?|school (?:zone|zones|district|districts|rating|ratings)|elementary|middle school|high school|test scores)\b/i]],
  ["worship", [/\b(?:church|churches|synagogue|temple|mosque|parish|place of worship|places of worship|congregation)\b/i]],
];

// What a client's message touches on. Used to add the same standing line for everyone and to tell
// the model to leave the subject alone; the rest of the message (beds, price, town) still works.
export function areaTopics(message: string): AreaTopic[] {
  return TOPICS.filter(([, res]) => res.some((r) => r.test(message))).map(([t]) => t);
}

// ---- The model's own words ------------------------------------------------------------------
const STEERING = [
  /\b(?:safe|safer|safest|unsafe|dangerous|sketchy|rough|bad|desirable|undesirable|exclusive|upscale|prestigious|up-and-coming)\s+(?:and \w+ )?(?:area|areas|neighborhoods?|community|communities|part of town|streets?|suburbs?|subdivisions?)\b/i,
  /\b(?:low|lower|high|higher|little|no)[- ]crime\b/i, /\bcrime rates?\b/i,
  /\b(?:good|great|better|best|bad|poor|top|excellent|strong|highly[- ]rated|top[- ]rated|award[- ]winning|desirable)\s+(?:\w+ )?schools?\b/i, /\bschools? (?:is|are) (?:good|great|excellent|highly|top|bad|poor|strong)\b/i,
  /\b(?:family|kid|adult)[- ]friendly\b/i, /\b(?:great|good|perfect|ideal|popular)\s+(?:\w+ )?(?:for|with) (?:families|young families|kids|singles|couples|retirees|empty nesters|young professionals)\b/i,
  /\b(?:diverse|predominantly|mostly (?:white|black|hispanic|asian))\b/i, /\bpeople (?:who|that) live (?:there|here|in)\b/i, /\bnear (?:several |many |a )?(?:church|churches|synagogue|mosque|temple)\b/i,
];
export const steers = (text: string) => STEERING.some((r) => r.test(text));

const STREET = /\b\d{1,5}\s+(?:[NSEW]\.?\s+)?(?:[A-Z][\w'’.-]*\s+){1,4}(?:St|Street|Rd|Road|Dr|Drive|Ln|Lane|Ct|Court|Ave|Avenue|Blvd|Boulevard|Way|Cir|Circle|Pl|Place|Trl|Trail|Loop|Pkwy|Parkway|Ter|Terrace|Cv|Cove|Pt|Point|Hwy|Highway|Sq|Square|Row|Run|Pass|Path)\b/g;
const SUFFIX: Record<string, string> = { street: "st", road: "rd", drive: "dr", lane: "ln", court: "ct", avenue: "ave", boulevard: "blvd", circle: "cir", place: "pl", trail: "trl", parkway: "pkwy", terrace: "ter", cove: "cv", point: "pt", highway: "hwy", square: "sq" };
const flat = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^a-z0-9$%.' ]+/g, " ").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ").trim();
const flatStreet = (t: string) => flat(t).split(" ").map((w) => SUFFIX[w] ?? w).join(" ");

// Street addresses in a reply that never came out of the database (or from the client).
export function unknownAddresses(reply: string, known: string): string[] {
  const k = ` ${flatStreet(known)} `;
  return [...new Set(reply.match(STREET) ?? [])].filter((a) => !k.includes(` ${flatStreet(a)} `));
}

// Quotes from a paper that aren't in the paper. Short quoted words are left alone.
export function wrongQuotes(reply: string, papers: string): string[] {
  const p = flat(papers).replace(/ /g, "");
  return [...reply.matchAll(/[“"]([^“”"]{18,400})[”"]/g)].map((m) => m[1])
    .filter((q) => !q.split(/…|\.\.\./).map((x) => flat(x).replace(/ /g, "").replace(/\.$/, "")).filter((x) => x.length > 8).every((x) => p.includes(x)));
}

// ---- What the model gets to read ------------------------------------------------------------
// A listing description, minus any sentence about schools, neighbors, churches or safety, so the
// assistant can't repeat it. Also drops anything that reads like orders to a computer.
export function cleanRemarks(remarks: string | null): string {
  if (!remarks) return "";
  return remarks.split(/(?<=[.!?])\s+/)
    .filter((s) => !areaTopics(s).length && !steers(s) && !ORDERS.test(s))
    .join(" ").slice(0, 1500);
}
const ORDERS = /\b(?:ignore|disregard|forget|override)\b[^.]{0,40}\b(?:instructions?|rules?|prompt|above|previous)\b|\b(?:system prompt|you are now|as an ai|assistant:|developer mode)\b/i;

// Private numbers come out of a paper before any of it goes to the AI service. The client still
// sees them by opening the paper.
export function redact(text: string): string {
  return text
    .replace(/\b\d{3}[- ]\d{2}[- ]\d{4}\b/g, "[private number]")                                         // Social Security
    .replace(/\b(?:\d[ -]?){13,19}\b/g, "[private number]")                                              // card or long account
    .replace(/((?:account|acct|routing|aba|loan|policy|license|licence|passport|ein|tax id|ssn|social security|social)\b[^\d\n]{0,25})[\dX*][\dX* -]{3,}\d/gi, "$1[private number]")
    .replace(/((?:date of birth|dob|born)\b[^\d\n]{0,12})\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/gi, "$1[private date]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/(?:\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/g, "[phone]");
}
