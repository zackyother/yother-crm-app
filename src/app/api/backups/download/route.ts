import { get } from "@vercel/blob";
import { requireAgent } from "@/lib/supabase-server";
import { backupPrefix, backupReady } from "@/lib/backup";

// Zack downloads one backup file. Only his own sign-in works, and only for this site's
// own backup folder. Nothing is cached.
export async function GET(req: Request) {
  const { agent } = await requireAgent();
  if (!agent) return new Response("Not found", { status: 404 });
  const path = new URL(req.url).searchParams.get("path") ?? "";
  if (!backupReady() || !path.startsWith(backupPrefix()) || path.includes("..") || !path.endsWith(".json.gz")) {
    return new Response("Not found", { status: 404 });
  }
  const r = await get(path, { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(r.stream, {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="${path.split("/").pop()}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
