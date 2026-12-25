import { signInCookie, supabaseServer } from "@/lib/supabase-server";

// Notes from a client's page that they opened a screen, or tapped a vendor's call, text or email
// button. Written with their own sign-in, never the service key: the database functions decide who it
// was and what may be counted, and skip Zack.
//
// It also keeps clients signed in. A sign-in is good for an hour and then has to be renewed, and a page
// can't save a renewed one, but this can. Every client page calls it, so opening a page renews the
// sign-in when it's due and stores it on their phone.
export async function POST(req: Request) {
  const done = new Response(null, { status: 204 });
  if (!(await signInCookie())) return done;
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const s = (k: string) => (typeof b?.[k] === "string" ? (b[k] as string).slice(0, 100) : null);
  const sb = await supabaseServer();
  if (s("vendor")) await sb.rpc("log_vendor_tap", { p_vendor: s("vendor"), p_action: s("action"), p_deal: s("deal") });
  else if (s("action")) await sb.rpc("log_client_activity", { p_action: s("action"), p_ref: s("ref"), p_deal: s("deal") });
  return done;
}
