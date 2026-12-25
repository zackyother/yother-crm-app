// "+1" numbers aren't all American. Canada and about 20 Caribbean countries share it, and the
// Caribbean ones cost far more to text, which is how "SMS pumping" fraud makes money off sign-up
// forms. New accounts may only use US numbers, so these area codes are turned away.
// US territories (Puerto Rico, USVI, Guam, Northern Marianas, American Samoa) stay allowed.
const NOT_US = new Set([
  // Canada
  "204", "226", "236", "249", "250", "257", "263", "289", "306", "343", "354", "365", "367", "368", "382", "387",
  "403", "416", "418", "428", "431", "437", "438", "450", "460", "468", "474", "506", "514", "519", "537", "548",
  "568", "579", "581", "584", "587", "600", "604", "613", "622", "639", "647", "672", "683", "705", "709", "742",
  "753", "778", "780", "782", "807", "819", "825", "867", "873", "879", "902", "905", "942",
  // Caribbean and Bermuda
  "242", "246", "264", "268", "284", "345", "441", "473", "649", "658", "664", "721", "758", "767", "784",
  "809", "829", "849", "868", "869", "876",
  // Not real numbers for people
  "456", "500", "521", "522", "523", "524", "525", "526", "527", "528", "529", "533", "544", "566", "577", "588", "555",
  "700", "710", "900", "976",
  // Toll-free: nobody's cell
  "800", "822", "833", "844", "855", "866", "877", "888",
]);

// True for a well-formed US mobile-style number in +1XXXXXXXXXX form.
export function isUsNumber(e164: string | null | undefined): boolean {
  const m = /^\+1([2-9]\d{2})([2-9]\d{2})(\d{4})$/.exec(e164 ?? "");
  if (!m) return false;
  const [, area, exchange] = m;
  if (NOT_US.has(area)) return false;
  if (area[1] === "1" && area[2] === "1") return false;  // N11 codes (211, 311, 911...)
  if (area[1] === "9" || /^(37|96)/.test(area)) return false;  // never handed out
  if (exchange === "555") return false;
  return true;
}
