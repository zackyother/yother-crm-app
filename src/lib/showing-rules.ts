import { fromCentral } from "@/lib/time";

// Reads ShowingTime's emails about Zack's own listings. Plain functions with no network, so they can
// be checked on their own (node scripts/check-showing-mail.mjs).
//
// ShowingTime's emails carry links that sign whoever opens them into Zack's ShowingTime account.
// Only the words are read here. Links are dropped with the rest of the HTML and never kept.

export type ShowingFeedback = { interest: string | null; experience: string | null; price: string | null; rating: number | null; comment: string | null };
export type ShowingEvent = {
  event: "requested" | "rescheduled" | "confirmed" | "cancelled" | "declined" | "feedback";
  appt: string; mls: string | null; address: string; starts: string; ends: string | null;
  agent: string | null; office: string | null; feedback: ShowingFeedback | null;
};
export type ShowingRead = { ok: ShowingEvent } | { skip: string } | { problem: string; mls?: string | null; address?: string | null };

const NAMED: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", hellip: "…", copy: "©" };
const char = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ");
const decode = (s: string) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (m, h, d, n) => (h ? char(parseInt(h, 16)) : d ? char(Number(d)) : NAMED[String(n).toLowerCase()] ?? m));

export function showingLines(html: string): string[] {
  const bare = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|head|title)\b[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>/g, "\n");
  return decode(bare).split(/[\r\n]+/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");
const clock = (s: string) => { const m = /^(\d{1,2}):(\d{2}) ?([AP])M$/i.exec(s.trim()); return m ? `${pad((Number(m[1]) % 12) + (m[3].toUpperCase() === "P" ? 12 : 0))}:${m[2]}` : null; };

const SUBJECT = /^SHOWING\s+(REQUESTED|CONFIRMED|RESCHEDULED|CANCELLED|CANCELED|DECLINED)\s*\|\s*(.+)$/i;
const FEEDBACK = /^FEEDBACK\s+RECEIVED\s*\|\s*(.+)$/i;
const SUBJECT_WHEN = /\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*,\s+(\d{1,2})\/(\d{1,2})\s+(\d{1,2}:\d{2}\s*[AP]M)\s*$/i;

// The questions on ShowingTime's feedback form, found by their words. The comments come last and
// can hold anything, so once they start only the email's own next heading ends them.
const ASKED: [keyof ShowingFeedback, RegExp][] = [
  ["interest", /^\d+\.\s.*interested in this listing/i], ["experience", /^\d+\.\s.*overall experience/i],
  ["price", /^\d+\.\s.*opinion of the price/i], ["rating", /^\d+\.\s.*rate this listing/i], ["comment", /^\d+\.\s.*comments/i],
];
const FEEDBACK_ENDS = /^(Publish to Seller|Manage Feedback|Appointment Details)$/i;
const noLinks = (s: string) => s.replace(/(?:https?:\/\/|www\.)\S+/gi, "").replace(/\s{2,}/g, " ").trim();

function readFeedback(lines: string[]): ShowingFeedback {
  const got: Record<string, string[]> = {};
  let on = "";
  for (const l of lines) {
    if (FEEDBACK_ENDS.test(l)) break;
    const q: string | undefined = on === "comment" ? undefined : ASKED.find(([, re]) => re.test(l))?.[0];
    if (q) { on = q; got[on] = []; continue; }
    if (on !== "comment" && /^\d+\.\s/.test(l)) { on = ""; continue; }   // a question we don't know
    if (on) got[on].push(l);
  }
  const text = (k: string, max: number) => noLinks((got[k] ?? []).join(k === "comment" ? "\n" : " ")).slice(0, max) || null;
  const r = Number(text("rating", 4));
  return { interest: text("interest", 80), experience: text("experience", 80), price: text("price", 80), rating: r >= 1 && r <= 5 ? Math.round(r) : null, comment: text("comment", 2000) };
}

export function readShowingMail(subject: string, html: string): ShowingRead {
  const s = subject.replace(/\s+/g, " ").trim();
  const booked = SUBJECT.exec(s), fb = FEEDBACK.exec(s);
  // "YOUR SHOWING ..." and "FEEDBACK REQUESTED" are about homes Zack shows buyers. Appraisals, agent
  // previews and photographers aren't buyers seeing the home.
  if (!booked && !fb) return { skip: "Not a showing on one of your listings" };
  const event = (fb ? "feedback" : booked![1].toLowerCase().replace("canceled", "cancelled")) as ShowingEvent["event"];
  const rest = fb ? fb[1] : booked![2];
  const sw = SUBJECT_WHEN.exec(rest);
  const address = rest.replace(SUBJECT_WHEN, "").trim();

  const lines = showingLines(html);
  const mls = lines.map((l) => /\bID#\s*([A-Z0-9-]+)/i.exec(l)?.[1]).find(Boolean) ?? null;
  const bad = (problem: string): ShowingRead => ({ problem, mls, address });
  // The last line of every email about one appointment ends in the same number: "LA BSQ CONF 905321017".
  const appt = lines.map((l) => /^[A-Z]{2,}(?: [A-Z]{2,}){1,4} (\d{6,12})$/.exec(l)?.[1]).filter(Boolean).pop();
  if (!appt) return bad("Couldn't find the appointment number");

  // A rescheduled showing lists the new time first, then the old one.
  const from = lines.findIndex((l) => /^Appointment Details$/i.test(l));
  let day: string | null = null, time: string[] | null = null;
  for (let i = Math.max(from, 0); i < lines.length - 1 && from >= 0; i++) {
    const d = /^[A-Za-z]{3,9}, ([A-Za-z]{3,9})\.? (\d{1,2}), (\d{4})$/.exec(lines[i]);
    const m = d ? MONTHS.indexOf(d[1].slice(0, 3).toLowerCase()) : -1;
    if (d && m >= 0) { day = `${d[3]}-${pad(m + 1)}-${pad(Number(d[2]))}`; time = lines[i + 1].split(/\s*[-–]\s*/); break; }
  }
  const t0 = time && clock(time[0]), t1 = time?.[1] ? clock(time[1]) : null;
  if (!day || !t0) return bad("Couldn't read the showing's date and time");
  if (sw && (`${pad(Number(sw[1]))}-${pad(Number(sw[2]))}` !== day.slice(5) || clock(sw[3].replace(/\s*([AP]M)/i, " $1")) !== t0)) return bad("The subject and the email give different times");

  const who = lines.findIndex((l) => /^Buyer['’]s Agent Details$/i.test(l));
  const name = who >= 0 ? lines[who + 1] ?? null : null;
  const named = !!name && /^[^\d@]{2,80}$/.test(name);
  const office = named && !/^[(\d]|@/.test(lines[who + 2] ?? "(") ? lines[who + 2] : null;

  let feedback: ShowingFeedback | null = null;
  if (event === "feedback") {
    feedback = readFeedback(lines);
    if (!Object.values(feedback).some((v) => v != null)) return bad("Couldn't read the feedback");
  }
  return { ok: { event, appt, mls, address, starts: fromCentral(`${day}T${t0}`)!, ends: t1 ? fromCentral(`${day}T${t1}`) : null, agent: named ? name : null, office, feedback } };
}

// Words that suggest an agent wrote something private about their buyer (health, family, money,
// background) or left contact details. Only a nudge for Zack to look twice before he shares.
const PRIVATE = /\b(handicap\w*|disab\w*|wheel ?chair\w*|walker|illness|sick\w*|cancer|surgery|medical|doctor|pregnan\w*|newborn|baby|kids?|child(?:ren)?|famil(?:y(?! room)|ies)|divorc\w*|separat(?:ed|ion)|widow\w*|passed away|death|elderly|retire[ed]*|church|religio\w*|christian|jewish|muslim|catholic|hispanic|latino|asian|immigra\w*|visa|military|veteran|pre-?approv\w*|pre-?qual\w*|budget|afford\w*|loan|lender|credit|income|(?:new|lost \w+|\w+'s) job|laid off|relocat\w*)\b/i;
export function mayBePrivate(comment: string | null | undefined): boolean {
  return !!comment && (PRIVATE.test(comment) || /\d{3}[-. )]*\d{3}[-. ]*\d{4}|\S+@\S+\.\w+/.test(comment));
}
