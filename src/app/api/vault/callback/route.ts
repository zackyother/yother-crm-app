import { cookies } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase-server";
import { exchangeCode, getVaultSettings, gmailAddress, runVaultCheck } from "@/lib/vault-mail";

export const maxDuration = 300;

const page = (title: string, body: string, status = 200) =>
  new Response(
    `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>` +
    `<body style="font-family:system-ui,sans-serif;max-width:520px;margin:48px auto;padding:0 20px;color:#16324F">` +
    `<h1 style="font-size:22px">${title}</h1><p style="font-size:16px;line-height:1.5">${body}</p></body>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

// Google sends Zack back here after he allows read-only access to the vault inbox. Only the vault
// address saved in vault_mail_settings is accepted. The first check runs right away.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const store = await cookies();
  const state = store.get("vault_oauth_state")?.value;
  store.delete({ name: "vault_oauth_state", path: "/api/vault" });
  if (url.searchParams.get("error")) return page("Not connected", "Google sign-in was cancelled, so nothing changed.", 400);
  if (!state || state !== url.searchParams.get("state")) return page("Not connected", "This sign-in link is out of date. Start again from the setup link.", 400);

  const db = supabaseAdmin();
  const s = await getVaultSettings(db);
  if (!s) return page("Not connected", "The vault inbox table isn't set up on this database yet.", 500);
  try {
    const tok = await exchangeCode(url.searchParams.get("code") ?? "", `${url.origin}/api/vault/callback`);
    const who = await gmailAddress(tok.access_token);
    if (who !== s.gmail_address.toLowerCase()) {
      return page("Wrong Google account", `You signed in as ${who}. Only ${s.gmail_address} can be connected. Start again and pick that account.`, 400);
    }
    if (!tok.refresh_token) return page("Not connected", "Google didn't hand over a lasting sign-in. Start again from the setup link.", 400);
    await db.from("vault_mail_settings").update({
      refresh_token: tok.refresh_token, connected_at: new Date().toISOString(), needs_reconnect: false,
      setup_token_hash: null, setup_token_expires_at: null,
    }).eq("id", 1);
  } catch (e) {
    return page("Not connected", (e as Error).message, 400);
  }

  const run = await runVaultCheck(db, 200_000).catch((e) => ({ filed: 0, waiting: 0, skipped: 0, failed: 0, messages: 0, note: (e as Error).message }));
  return page("Vault inbox connected",
    `Your CRM now checks ${s.gmail_address} every 15 minutes. First check: ${run.filed} file${run.filed === 1 ? "" : "s"} filed and shown to your clients` +
    (run.waiting ? `, ${run.waiting} waiting for a deal` : "") + (run.skipped ? `, ${run.skipped} skipped` : "") +
    (run.failed ? `, ${run.failed} to retry` : "") + `.${run.note ? " " + run.note : ""} You can close this page.`);
}
