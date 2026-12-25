// Where to send someone after they sign in or tap a choice: only ever a page on this site.
// Browsers read "/\evil.example" and "/<tab>/evil.example" as another website, so checking for a
// single leading slash isn't enough. The address is worked out the way a browser would, and
// anything that leaves this site, or tries to, becomes the fallback.
const HERE = "https://here.invalid";

export function safeNext(next: unknown, fallback = "/"): string {
  if (typeof next !== "string" || next.length > 2000) return fallback;
  if (!next.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(next) || /^\/(\/|%2f|%5c)/i.test(next)) return fallback;
  try {
    const u = new URL(next, HERE);
    const path = u.pathname + u.search + u.hash;
    // "/.//evil.example" stays on this site here but starts with two slashes once it's passed on.
    return u.origin === HERE && !/^\/(\/|%2f|%5c)/i.test(path) ? path : fallback;
  } catch {
    return fallback;
  }
}
