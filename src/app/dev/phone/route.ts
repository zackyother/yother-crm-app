import { isStaging } from "@/lib/staging";

// Test site only: shows any page of this site inside a phone-sized frame (390 x 844), so phone layouts can be checked from a desktop browser.
export function GET(req: Request) {
  if (!isStaging()) return new Response("Not found", { status: 404 });
  const u = new URL(req.url);
  const p = u.searchParams.get("p") || "/console";
  const w = Math.min(1400, Math.max(320, Number(u.searchParams.get("w")) || 390));
  const h = Math.min(9000, Math.max(480, Number(u.searchParams.get("h")) || 844));
  const safe = p.startsWith("/") && !p.startsWith("//") ? p : "/console";
  const html = `<!doctype html><meta name="viewport" content="width=device-width"><title>Phone preview</title>
<body style="margin:0;background:#2b2f36;display:grid;place-items:start center;padding:12px">
<iframe src="${safe.replace(/"/g, "&quot;")}" style="width:${w}px;height:${h}px;border:0;border-radius:28px;background:#fff;box-shadow:0 10px 40px #0008"></iframe></body>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
