// Zack works in Central time, but the server runs in UTC. These helpers keep dates and
// times on the forms in Central time, including across daylight saving changes.
export const TZ = "America/Chicago";

function parts(d: Date) {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(d)) p[x.type] = x.value;
  return p;
}

// Minutes Central time is ahead of UTC at that moment (-360 in winter, -300 in summer).
function offsetMinutes(d: Date) {
  const p = parts(d);
  const asIfUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asIfUtc - Math.floor(d.getTime() / 1000) * 1000) / 60000);
}

// "2026-12-20T14:00" typed on a form, read as Central time, to an ISO time for the database.
export function fromCentral(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(local)) return null;
  const asUtc = new Date(`${local.slice(0, 16)}:00Z`);
  const first = new Date(asUtc.getTime() - offsetMinutes(asUtc) * 60000);
  return new Date(asUtc.getTime() - offsetMinutes(first) * 60000).toISOString();
}

// An ISO time from the database to the "YYYY-MM-DDTHH:mm" a datetime-local box shows.
export function toCentralInput(iso?: string | null): string {
  if (!iso) return "";
  const p = parts(new Date(iso));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// Today's date in Central time, as YYYY-MM-DD.
export function centralToday(): string {
  const p = parts(new Date());
  return `${p.year}-${p.month}-${p.day}`;
}

export function showCentral(iso?: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-US", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" });
}
