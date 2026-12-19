import { isStaging } from "@/lib/staging";
import before from "@/dev-preview/crm-before";
import after from "@/dev-preview/crm-after";

// Test site only: the Yother Realty CRM page (normally opened on claude.ai) with made-up sample data, to check its layout.
export function GET(req: Request) {
  if (!isStaging()) return new Response("Not found", { status: 404 });
  const v = new URL(req.url).searchParams.get("v");
  return new Response(v === "before" ? before : after, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
