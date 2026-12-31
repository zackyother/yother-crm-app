import { NextResponse } from "next/server";
import { daysUntil, isAhead } from "@/app/deal/card-bits";
import { calTour, dateEvent, dayEvent, icsFile, tourEvents, type CalEvent } from "@/lib/calendar";
import { CAL, calWho } from "@/lib/calendar-wording";
import { keyDates } from "@/lib/key-dates";
import { getMlsSettings } from "@/lib/mls";
import { signedIn } from "@/lib/supabase-server";
import { PORTAL_LINK } from "@/lib/text-context";

// The calendar file behind "Add to calendar" (iPhone, Mac, Outlook). It's read with the client's own
// sign-in, so the database's rules decide whose showings and dates it can hold: nobody signed out, and
// nobody on another deal, gets anything. It's made fresh on each tap and never stored.
//   ?deal=..&tour=<id>        one showing            ?deal=..&date=<step id>|closing   one key date
//   ?deal=..&day=2027-01-03   that day's showings    ?deal=..&date=all                 every key date
//   &one=1                    the day as one entry
const ID = /^[0-9a-f-]{36}$/i;

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, id = q.get("deal") ?? "", tour = q.get("tour"), day = q.get("day"), date = q.get("date");
  const who = await signedIn().catch(() => null);
  if (!who) return note(CAL.failed, 503);
  const { sb, user } = who;
  if (!user) return NextResponse.redirect(new URL("/login?next=/deal", req.url));
  if (!ID.test(id)) return note(CAL.gone, 404);

  const [deal, tours, steps, settings] = await Promise.all([
    sb.from("deals").select("id,address,closing_on").eq("id", id).eq("status", "active").maybeSingle(),
    tour || day ? sb.from("deal_homes").select("id,address,tour_at,listings(unparsed_address,city,internet_address_display_yn)").eq("deal_id", id).order("sort") : null,
    date ? sb.from("deal_steps").select("id,label,due_at,done").eq("deal_id", id).order("sort") : null,
    getMlsSettings(sb),
  ]);
  if (deal.error || tours?.error || steps?.error) return note(CAL.failed, 503, id);
  if (!deal.data) return note(CAL.gone, 404);

  const d = deal.data as { id: string; address: string | null; closing_on: string | null }, w = calWho(settings, `${PORTAL_LINK}/deal?deal=${id}`);
  let events: CalEvent[] = [];
  if (tours) {
    const list = tourEvents((tours.data as unknown as Parameters<typeof calTour>[0][]).map(calTour), w).filter((t) => (tour ? t.id === tour : t.day === day));
    events = list.length > 1 && q.has("one") ? [dayEvent(list, id, w)] : list;
  } else if (steps) {
    events = keyDates(steps.data ?? [], d.closing_on, daysUntil).filter((x) => isAhead(x.at) && (date === "all" || x.id === date)).map((x) => dateEvent(x, d, w));
  }
  if (!events.length) return note(CAL.gone, 404, id);
  return new NextResponse(icsFile(events), { headers: {
    "Content-Type": "text/calendar; charset=utf-8",
    "Content-Disposition": `inline; filename="${tours ? "showings" : "key-dates"}.ics"`,
    "Cache-Control": "private, no-store",
  } });
}

// When there's nothing to add: one line and a way back, since a page saved to the Home Screen has no Back button.
function note(line: string, status: number, deal?: string) {
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${CAL.title}</title><body style="font:17px/1.5 system-ui,sans-serif;max-width:26rem;margin:20vh auto;padding:0 24px"><p>${line}</p><p><a href="/deal${deal ? `?deal=${deal}` : ""}" style="display:inline-block;padding:12px 0">${CAL.back}</a></p></body></html>`;
  return new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
}
