import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "crypto";
import { DOC_BUCKET, DOC_MAX_BYTES, docType, safeFileName } from "@/lib/documents";
import {
  type DealLite, categoryFor, dealsForFile, labelFor, loopAddressFromBody, loopAddressFromSubject, matchDeals, sameDocument, senderVerified,
  dealsForOwnFile, matchOwnMail, ownSenderVerified, replaceWithOwn,
} from "@/lib/vault-rules";
import { runShowingCheck, type ShowingRun } from "@/lib/showing-mail";

// Reads the vault Gmail inbox (read-only Google access) and files Dotloop shares into deal folders,
// plus any PDF Zack emails or forwards there from his own address (own_sender) with the property's
// address in it.
// Nothing here sends, deletes or changes mail.

export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";

export type VaultSettings = {
  gmail_address: string; allowed_sender: string; own_sender?: string | null; showing_sender?: string | null; refresh_token: string | null;
  needs_reconnect: boolean; setup_token_hash: string | null; setup_token_expires_at: string | null;
};

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const googleReady = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export async function getVaultSettings(db: SupabaseClient): Promise<VaultSettings | null> {
  const { data } = await db.from("vault_mail_settings").select("*").eq("id", 1).maybeSingle();
  return (data as VaultSettings) ?? null;
}

export async function exchangeCode(code: string, redirectUri: string) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, redirect_uri: redirectUri, grant_type: "authorization_code",
      client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Google sign-in failed (${j.error ?? r.status})`);
  return j as { access_token: string; refresh_token?: string };
}

async function accessToken(refreshToken: string) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken, grant_type: "refresh_token",
      client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  });
  const j = await r.json();
  if (!r.ok) {
    const e = new Error(`Google refused the saved sign-in (${j.error ?? r.status})`) as Error & { reconnect?: boolean };
    e.reconnect = j.error === "invalid_grant";
    throw e;
  }
  return j.access_token as string;
}

export async function gmailAddress(token: string) {
  const r = await fetch(`${GMAIL}/profile`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Couldn't read the Gmail account (${r.status})`);
  return ((await r.json()).emailAddress as string).toLowerCase();
}

type Part = { filename?: string; mimeType?: string; body?: { attachmentId?: string; size?: number; data?: string }; parts?: Part[] };
// The email's text, for shares whose subject doesn't name the loop. Dotloop sends some of these as
// HTML only, so the HTML is turned into plain lines when there's no text part.
const partsOf = (p: Part, type: string): string =>
  p.mimeType === type && p.body?.data && !p.filename
    ? Buffer.from(p.body.data, "base64url").toString("utf8")
    : (p.parts ?? []).map((x) => partsOf(x, type)).join("\n");
const htmlToLines = (html: string) =>
  html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
const plainTextOf = (p: Part): string => {
  const text = partsOf(p, "text/plain");
  return /for\s+loop:/i.test(text) ? text : `${text}\n${htmlToLines(partsOf(p, "text/html"))}`;
};
// An email Zack wrote or forwarded, as plain text.
const ownTextOf = (p: Part): string => partsOf(p, "text/plain") || htmlToLines(partsOf(p, "text/html"));
const attachmentsOf = (p: Part): Part[] =>
  [...(p.filename && p.body?.attachmentId ? [p] : []), ...(p.parts ?? []).flatMap(attachmentsOf)];

async function gmail<T>(token: string, path: string): Promise<T> {
  const r = await fetch(`${GMAIL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Gmail error ${r.status} on ${path.split("?")[0]}`);
  return r.json() as Promise<T>;
}

export type VaultRun = { filed: number; waiting: number; skipped: number; failed: number; messages: number; note?: string; showings?: ShowingRun | null };

// One pass over the inbox. Safe to run as often as you like: every attachment is recorded in
// vault_mail_items and never filed twice. Attachments whose loop has no deal yet are tried again
// on every pass, so they file themselves once Zack adds the deal.
export async function runVaultCheck(db: SupabaseClient, budgetMs = 240_000): Promise<VaultRun> {
  const started = Date.now();
  const out: VaultRun = { filed: 0, waiting: 0, skipped: 0, failed: 0, messages: 0 };
  const s = await getVaultSettings(db);
  if (!s?.refresh_token || !googleReady()) return { ...out, note: "Vault inbox isn't connected yet." };

  let token: string;
  try {
    token = await accessToken(s.refresh_token);
  } catch (e) {
    const err = e as Error & { reconnect?: boolean };
    await db.from("vault_mail_settings").update({
      last_check_at: new Date().toISOString(), last_result: err.message, needs_reconnect: !!err.reconnect,
    }).eq("id", 1);
    return { ...out, note: err.message };
  }

  const idsFrom = async (sender: string) => {
    const q = encodeURIComponent(`from:${sender} has:attachment newer_than:180d`);
    const list = await gmail<{ messages?: { id: string }[] }>(token, `/messages?q=${q}&maxResults=100`);
    return (list.messages ?? []).map((m) => m.id);
  };
  // Zack's own emails count only once own_sender is set (null = Dotloop only).
  const ownIds = new Set(s.own_sender ? await idsFrom(s.own_sender) : []);
  const ids = [...ownIds, ...(await idsFrom(s.allowed_sender)).filter((id) => !ownIds.has(id))];

  // What's already settled: a message is done once none of its rows are waiting or failed.
  const { data: seen } = ids.length
    ? await db.from("vault_mail_items").select("message_id,status").in("message_id", ids)
    : { data: [] as { message_id: string; status: string }[] };
  const open = new Set((seen ?? []).filter((r) => r.status === "no_deal" || r.status === "failed").map((r) => r.message_id));
  const done = new Set((seen ?? []).map((r) => r.message_id).filter((id) => !open.has(id)));

  const { data: dealRows } = await db.from("deals").select("id,kind,address,status,created_at");
  const deals = (dealRows ?? []) as DealLite[];

  for (const id of ids) {
    if (done.has(id)) continue;
    if (Date.now() - started > budgetMs) { out.note = "Stopped early to stay inside the time limit; the next check carries on."; break; }
    out.messages++;
    const msg = await gmail<{ internalDate?: string; payload: Part & { headers?: { name: string; value: string }[] } }>(token, `/messages/${id}?format=full`);
    const headers = msg.payload.headers ?? [];
    const h = (n: string) => headers.filter((x) => x.name.toLowerCase() === n).map((x) => x.value);
    const subject = h("subject")[0] ?? "";
    const received = msg.internalDate ? new Date(Number(msg.internalDate)).toISOString() : null;
    const own = ownIds.has(id);
    const mine = own ? matchOwnMail(subject, ownTextOf(msg.payload), deals) : null;
    const loop = mine ? mine.address : loopAddressFromSubject(subject) ?? loopAddressFromBody(plainTextOf(msg.payload));
    const atts = attachmentsOf(msg.payload);
    const verified = own
      ? ownSenderVerified({ from: h("from"), to: [...h("to"), ...h("cc")], auth: h("authentication-results") }, s.own_sender!, s.gmail_address)
      : senderVerified(h("from")[0] ?? "", h("authentication-results"), s.allowed_sender);
    const matched = mine ? mine.deals : loop ? matchDeals(loop, deals) : [];

    const record = async (row: Record<string, unknown>) => {
      await db.from("vault_mail_items").upsert({ ...row, message_id: id, subject, loop_address: loop, received_at: received, updated_at: new Date().toISOString() }, { onConflict: "item_key" });
    };

    // Dotloop can attach two files with the same name to one email (each side's agency disclosure,
    // two addenda). The second one is a different paper, so it gets " 2" on its name and its own key.
    const seen = new Map<string, number>();
    for (const a of atts) {
      const k = (seen.get(a.filename!) ?? 0) + 1;
      seen.set(a.filename!, k);
      const name = k > 1 ? a.filename!.replace(/(\.[a-z0-9]{2,5})?$/i, ` ${k}$1`) : a.filename!;
      const base = { attachment_name: name };
      if (!verified) { await record({ ...base, item_key: `${id}|${name}|none`, status: "failed", note: own ? "Couldn't confirm this email came from you" : "Couldn't confirm the email came from Dotloop" }); out.failed++; continue; }
      const type = docType(name);
      if (!type) { await record({ ...base, item_key: `${id}|${name}|none`, status: "skipped", note: "Not a file type the folders take" }); out.skipped++; continue; }
      // Emails carry signature pictures and logos, so only PDFs count from Zack's own mail.
      if (own && type !== "application/pdf") { await record({ ...base, item_key: `${id}|${name}|none`, status: "skipped", note: "Only PDFs are filed from your own emails" }); out.skipped++; continue; }
      if ((a.body?.size ?? 0) > DOC_MAX_BYTES) { await record({ ...base, item_key: `${id}|${name}|none`, status: "skipped", note: "Over 25 MB" }); out.skipped++; continue; }
      const pick = own ? dealsForOwnFile(name, subject, matched) : { deals: dealsForFile(name, matched) };
      const targets = pick.deals;
      if (!targets.length) { await record({ ...base, item_key: `${id}|${name}|none`, status: "no_deal", note: mine ? mine.why ?? pick.why : loop ? "No deal at this address yet" : "No address in the email subject" }); out.waiting++; continue; }

      try {
        const att = await gmail<{ data: string; size: number }>(token, `/messages/${id}/attachments/${a.body!.attachmentId}`);
        const bytes = Buffer.from(att.data, "base64url");
        if (own && bytes.subarray(0, 1024).indexOf("%PDF-") < 0) { await record({ ...base, item_key: `${id}|${name}|none`, status: "skipped", note: "This file isn't a real PDF" }); out.skipped++; continue; }
        for (const d of targets) {
          const key = `${id}|${name}|${d.id}`;
          const { data: prior } = await db.from("vault_mail_items").select("status").eq("item_key", key).maybeSingle();
          if (prior?.status === "filed") continue;
          const docId = crypto.randomUUID();
          const file = safeFileName(name);
          const path = `${d.id}/${docId}/${file}`;
          const up = await db.storage.from(DOC_BUCKET).upload(path, bytes, { contentType: type, upsert: false });
          if (up.error) throw new Error(`Storage: ${up.error.message}`);
          // Zack's rules (Dec 22): "I'd like for my clients to see anything that I've shared to the
          // vault. That's what it's for." and "Always use the latest document shared as the one they
          // see." Every filed paper is shown to the deal's clients; a newer copy of paperwork already in
          // the folder takes its place, and the old one leaves their view (Zack still has it).
          const { data: older } = await db.from("deal_documents").select("id,label,visible_to_client").eq("deal_id", d.id).eq("status", "ready");
          const { label, replaced } = own
            ? replaceWithOwn(name, older ?? [])
            : { label: labelFor(name), replaced: (older ?? []).filter((o) => sameDocument(o.label, labelFor(name))) };
          const ins = await db.from("deal_documents").insert({
            id: docId, deal_id: d.id, category: categoryFor(name), label, file_name: file,
            content_type: type, size_bytes: bytes.length, storage_path: path,
            visible_to_client: true, status: "ready",
          });
          if (ins.error) { await db.storage.from(DOC_BUCKET).remove([path]); throw new Error(`Saving the file: ${ins.error.message}`); }
          for (const o of replaced) {
            await db.from("deal_documents").update({ visible_to_client: false, label: `${labelFor(o.label.replace(/\s*\(earlier version\)$/i, ""))} (earlier version)`.slice(0, 160) }).eq("id", o.id);
          }
          await record({ ...base, item_key: key, deal_id: d.id, document_id: docId, status: "filed", note: replaced.length ? "Filed and shown in place of the earlier copy" : "Filed and shown to the clients" });
          out.filed++;
        }
        await db.from("vault_mail_items").delete().eq("item_key", `${id}|${name}|none`);
      } catch (e) {
        await record({ ...base, item_key: `${id}|${name}|none`, status: "failed", note: (e as Error).message.slice(0, 300) });
        out.failed++;
      }
    }
  }

  // ShowingTime emails (showings and feedback on Zack's listings) come through the same inbox. A
  // problem there never holds up the papers.
  let showings = "";
  try {
    out.showings = await runShowingCheck(db, s.showing_sender, (path) => gmail(token, path), started + budgetMs);
    if (out.showings) showings = `. Showing emails: saved ${out.showings.saved}, home not in the CRM ${out.showings.waiting}, not needed ${out.showings.skipped}, failed ${out.showings.failed}`;
  } catch (e) {
    showings = `. Showing emails: ${(e as Error).message.slice(0, 200)}`;
  }

  const summary = `Filed ${out.filed}, waiting for a deal ${out.waiting}, skipped ${out.skipped}, failed ${out.failed}` + (out.note ? `. ${out.note}` : "") + showings;
  await db.from("vault_mail_settings").update({ last_check_at: new Date().toISOString(), last_result: summary, needs_reconnect: false }).eq("id", 1);
  return out;
}
