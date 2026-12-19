import { isStaging } from "@/lib/staging";
import { signInHtml, signInText } from "@/lib/sign-in-email";

// Test site only: what a client's sign-in email looks like (sample code, link goes nowhere).
export function GET(req: Request) {
  if (!isStaging()) return new Response("Not found", { status: 404 });
  const link = "https://yother-crm-app.vercel.app/auth/confirm?token_hash=SAMPLE&type=email&next=%2F";
  const text = new URL(req.url).searchParams.has("text");
  return new Response(text ? signInText("482913", link) : signInHtml("482913", link), {
    headers: { "content-type": text ? "text/plain; charset=utf-8" : "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
