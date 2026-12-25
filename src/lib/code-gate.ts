import { createHash } from "node:crypto";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase-server";

// Caps on codes and "reply YES" texts, so nobody can use a form here to run up a texting bill or
// flood a stranger. The counting is in the database (signup_gate and sign_in_gate, migration 0036),
// and numbers, addresses and senders are stored hashed.
const hash = (s: string) => createHash("sha256").update(`${s}|yother-signup`).digest("hex").slice(0, 40);

export function senderIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
}

// The server's own key when there is one: those calls are counted apart from any a stranger makes
// straight to the database, so made-up calls can't use up the caps. The test site has no key.
export async function gateDb() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseAdmin() : supabaseServer();
}

type Channel = "phone" | "email";
async function ask(fn: "signup_gate" | "sign_in_gate", req: Request, channel: Channel, who: string) {
  const ip = senderIp(req);
  const { data, error } = await (await gateDb()).rpc(fn, { p_channel: channel, p_who_hash: hash(who), p_source_hash: ip ? hash(`ip:${ip}`) : null });
  if (error) console.error("The cap on codes couldn't be checked", { fn, code: error.code });
  return data as boolean | null;
}

// A new account's code, or a "reply YES" text. No clear yes means nothing is sent.
export const mayStart = async (req: Request, channel: Channel, who: string) => (await ask("signup_gate", req, channel, who)) === true;
// A sign-in code. Codes go only to people with a page, so a hiccup in the count never locks them out.
export const maySignIn = async (req: Request, channel: Channel, who: string) => (await ask("sign_in_gate", req, channel, who)) !== false;

// A code that didn't go out, for the server's log: what went wrong, never who it was for.
// "otp_disabled" is Supabase's word for "no such client", which isn't a failure.
export function logSendFailure(what: string, e: unknown) {
  const { code, status } = (e ?? {}) as { code?: string; status?: number };
  if (code !== "otp_disabled") console.error(`${what} didn't go out`, { code: code ?? "unknown", status });
}
