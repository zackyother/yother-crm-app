import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "crypto";
import { DOC_BUCKET, DOC_MAX_BYTES, docType, safeFileName } from "@/lib/documents";
import {
  type DealLite, categoryFor, dealsForFile, labelFor, labelsFor, loopAddressFromBody, loopAddressFromSubject, matchLoop, sameDocument, dotloopProblem, loopKey,
  dealsForOwnFile, matchOwnMail, ownName, ownSenderVerified, replaceWithOwn,
} from "@/lib/vault-rules";
import { everyRow } from "@/lib/every-row";
import { runShowingCheck, type ShowingRun } from "@/lib/showing-mail";

// Reads the vault Gmail inbox (read-only Google access) and files Dotloop shares into deal folders,
// plus any PDF Zack emails or forwards there from his own address (own_sender) with the property's
// address in it.
// Nothing here sends, deletes or changes mail.
//
// Two locks stand between a Dotloop email and a client's page: the email has to prove it came from
// Dotloop with Zack's name on it (dotloopProblem), and the Dotloop deal it's from has to be one Zack has
// okayed (loopKey, "Papers waiting for your OK" on Today). His OK is asked once per Dotloop deal.

export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";

export const AGENT_NAME = "Zack Yother";

// Zack's answer on each Dotloop deal is a row in vault_mail_items with item_key "loop:<number>":
// no_deal = waiting for him, filed = okayed, skipped = he said it isn't his. A paper held for that
// answer has an item_key ending "|loop:<number>".
export const HOLD_NOTE = "Waiting for your OK on this Dotloop deal";
export const ANSWERED = "Your answer on Today";
export const CLEARED = "Cleared from Today";
// How many emails back one check looks for each sender (100 to a page).
const MAX_PAGES = 10;
const LOOP_ROWS = "Dotloop deal";
const START = "loop:start";
// Every Dotloop email up to this moment was checked by hand (Dec 24, 2026): all 28 carried Zack's name
// and matched his own deals. The deals they came from keep filing without asking him again.
const CHECKED_THROUGH = "2026-12-25T03:00:00.000Z";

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

type Item = { item_key: string; status: string; note: string | null; document_id: string | null; side?: string | null };
const earlier = (label: string) => `${labelFor(label.replace(/\s*\(earlier version\)$/i, "")).slice(0, 120)} (earlier version)`;
type Mail = { internalDate?: string; payload: Part & { headers?: { name: string; value: string }[] } };
const headersOf = (m: Mail) => (n: string) => (m.payload.headers ?? []).filter((x) => x.name.toLowerCase() === n).map((x) => x.value);
const dotloopCheck = (m: Mail, s: VaultSettings) => {
  const h = headersOf(m);
  return dotloopProblem({ from: h("from"), to: h("to"), subject: h("subject"), auth: h("authentication-results") }, { sender: s.allowed_sender, vault: s.gmail_address, name: AGENT_NAME });
};
const linksOf = (p: Part) => `${partsOf(p, "text/html")}\n${partsOf(p, "text/plain")}`;
const REMEMBERED = "Already filing before your OK was asked for";

// Zack's answers so far. The first time this runs, it also remembers the Dotloop deals whose papers were
// already filed and checked, so nothing he shares there starts waiting.
async function loopAnswers(db: SupabaseClient, token: string, s: VaultSettings): Promise<Map<string, string>> {
  const read = async () => {
    const { data, error } = await db.from("vault_mail_items").select("item_key,status").eq("attachment_name", LOOP_ROWS);
    if (error) throw new Error(`Couldn't read your answers on Dotloop deals: ${error.message}`);
    return new Map((data ?? []).filter((r) => r.item_key.startsWith("loop:")).map((r) => [r.item_key as string, r.status as string]));
  };
  const answers = await read();
  if (answers.has(START)) return answers;
  const { data: filed, error } = await db.from("vault_mail_items").select("message_id,loop_address,received_at").eq("status", "filed");
  if (error) throw new Error(`Couldn't read the filed papers: ${error.message}`);
  const known = new Map((filed ?? []).filter((r) => r.received_at && new Date(r.received_at) <= new Date(CHECKED_THROUGH)).map((r) => [r.message_id as string, r]));
  for (const [id, r] of known) {
    let msg: Mail;
    try { msg = await gmail<Mail>(token, `/messages/${id}?format=full`); } catch (e) {
      if (/Gmail error 40[04]/.test((e as Error).message)) continue; // the email was deleted since
      throw e;
    }
    if (dotloopCheck(msg, s)) continue;
    await saveLoop(db, loopKey(linksOf(msg.payload), id), "filed", { loop_address: r.loop_address, received_at: r.received_at, note: REMEMBERED });
  }
  await saveLoop(db, "start", "skipped", { note: "Dotloop deals that were already filing are remembered" });
  return read();
}

// Only ever adds a row: an answer Zack has already given is never written over.
async function saveLoop(db: SupabaseClient, loop: string, status: string, row: Record<string, unknown>) {
  const key = `loop:${loop}`;
  const { error } = await db.from("vault_mail_items").insert({ ...row, item_key: key, message_id: key, attachment_name: LOOP_ROWS, status, updated_at: new Date().toISOString() });
  if (error && error.code !== "23505") throw new Error(`Couldn't save a Dotloop deal: ${error.message}`);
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

  let loops: Map<string, string> | null = null;
  try {
    loops = await loopAnswers(db, token, s);
  } catch (e) {
    // Without Zack's answers no Dotloop paper can be filed safely, so those wait for the next check. His
    // own emails and the showing emails carry on.
    out.note = `Dotloop papers wait for the next check: ${(e as Error).message}`.slice(0, 300);
  }

  const idsFrom = async (sender: string) => {
    const q = encodeURIComponent(`from:${sender} has:attachment newer_than:180d`);
    const found: string[] = [];
    let next: string | undefined;
    for (let n = 0; n === 0 || (next && n < MAX_PAGES); n++) {
      const list = await gmail<{ messages?: { id: string }[]; nextPageToken?: string }>(token, `/messages?q=${q}&maxResults=100${next ? `&pageToken=${encodeURIComponent(next)}` : ""}`);
      found.push(...(list.messages ?? []).map((m) => m.id));
      next = list.nextPageToken;
    }
    return found;
  };
  // Zack's own emails count only once own_sender is set (null = Dotloop only).
  const ownIds = new Set(s.own_sender ? await idsFrom(s.own_sender) : []);
  const ids = [...ownIds, ...(loops ? await idsFrom(s.allowed_sender) : []).filter((id) => !ownIds.has(id))];

  // What's already settled: a message is done once none of its rows are waiting or failed.
  const seen: { message_id: string; status: string }[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    seen.push(...await everyRow<{ message_id: string; status: string }>(() => db.from("vault_mail_items").select("message_id,status").in("message_id", ids.slice(i, i + 100)).order("id")));
  }
  const open = new Set(seen.filter((r) => r.status === "no_deal" || r.status === "failed").map((r) => r.message_id));
  const done = new Set(seen.map((r) => r.message_id).filter((id) => !open.has(id)));

  // Oldest first, by when each email arrived, so of several copies of a paper the latest one shared is
  // the one left showing.
  const todo: { id: string; at: number }[] = [];
  const left = ids.filter((id) => !done.has(id));
  for (let i = 0; i < left.length; i += 10) {
    todo.push(...await Promise.all(left.slice(i, i + 10).map(async (id) => ({ id, at: Number((await gmail<{ internalDate?: string }>(token, `/messages/${id}?format=minimal`)).internalDate ?? 0) }))));
  }
  todo.sort((a, b) => a.at - b.at);

  const { data: dealRows, error: noDeals } = await db.from("deals").select("id,kind,address,status,created_at");
  if (noDeals) throw new Error(`Couldn't read the deals: ${noDeals.message}`); // or every paper would look like it has no home
  const deals = (dealRows ?? []) as DealLite[];

  for (const { id } of todo) {
    if (Date.now() - started > budgetMs) { out.note = "Stopped early to stay inside the time limit; the next check carries on."; break; }
    out.messages++;
    const msg = await gmail<Mail>(token, `/messages/${id}?format=full`);
    const h = headersOf(msg);
    const subject = h("subject")[0] ?? "";
    const received = msg.internalDate ? new Date(Number(msg.internalDate)).toISOString() : null;
    const own = ownIds.has(id);
    const mine = own ? matchOwnMail(subject, ownTextOf(msg.payload), deals) : null;
    const loop = mine ? mine.address : loopAddressFromSubject(subject) ?? loopAddressFromBody(plainTextOf(msg.payload));
    const atts = attachmentsOf(msg.payload);
    const problem = !own ? dotloopCheck(msg, s)
      : ownSenderVerified({ from: h("from"), to: [...h("to"), ...h("cc")], auth: h("authentication-results") }, s.own_sender!, s.gmail_address) ? null : "Couldn't confirm this email came from you";
    const from = own ? null : loopKey(linksOf(msg.payload), id);
    const place = mine ?? (loop ? matchLoop(loop, deals) : { deals: [], why: "No address in the email subject" });
    const matched = place.deals;
    const { data: rows, error: noRows } = await db.from("vault_mail_items").select("*").eq("message_id", id);
    if (noRows) throw new Error(`Couldn't read what's already filed: ${noRows.message}`);
    const before = new Map(((rows ?? []) as Item[]).map((r) => [r.item_key, r]));
    const fromThisEmail = new Set([...before.values()].map((r) => r.document_id).filter(Boolean));

    const record = async (row: Record<string, unknown>) => {
      await db.from("vault_mail_items").upsert({ ...row, message_id: id, subject, loop_address: loop, received_at: received, updated_at: new Date().toISOString() }, { onConflict: "item_key" });
      // Settled some other way, so it's no longer held for Zack's OK.
      if (from && String(row.item_key).endsWith("|none")) await db.from("vault_mail_items").delete().eq("item_key", `${id}|${row.attachment_name}|loop:${from}`);
    };

    // Dotloop can attach two files with the same name to one email (each side's agency disclosure,
    // two addenda). The second one is a different paper, so it gets " 2" on its name and its own key,
    // or the next number when the email already has a file called that.
    const used = new Set<string>();
    const names = atts.map((a) => {
      let name = a.filename!;
      for (let k = 2; used.has(name) || (name !== a.filename && atts.some((x) => x.filename === name)); k++) name = a.filename!.replace(/(\.[a-z0-9]{2,5})?$/i, ` ${k}$1`);
      used.add(name);
      return name;
    });
    const labels = labelsFor(names, own ? ownName : labelFor);
    for (const [i, a] of atts.entries()) {
      const name = names[i];
      const base = { attachment_name: name };
      if (problem) { await record({ ...base, item_key: `${id}|${name}|none`, status: "failed", note: problem }); out.failed++; continue; }
      const type = docType(name);
      if (!type) { await record({ ...base, item_key: `${id}|${name}|none`, status: "skipped", note: "Not a file type the folders take" }); out.skipped++; continue; }
      // Emails carry signature pictures and logos, so only PDFs count from Zack's own mail.
      if (own && type !== "application/pdf") { await record({ ...base, item_key: `${id}|${name}|none`, status: "skipped", note: "Only PDFs are filed from your own emails" }); out.skipped++; continue; }
      if ((a.body?.size ?? 0) > DOC_MAX_BYTES) { await record({ ...base, item_key: `${id}|${name}|none`, status: "skipped", note: "Over 25 MB" }); out.skipped++; continue; }
      if (from && loops) {
        let answer = loops.get(`loop:${from}`);
        if (!answer) {
          answer = "no_deal";
          await saveLoop(db, from, answer, { subject, loop_address: loop, received_at: received, note: HOLD_NOTE });
          loops.set(`loop:${from}`, answer);
        }
        if (answer !== "filed") {
          const { data: shown } = await db.from("vault_mail_items").select("id").eq("message_id", id).eq("attachment_name", name).eq("status", "filed");
          if (shown?.length) continue; // filed before his OK was asked for
          const refused = answer === "skipped";
          // Keeps the "you said no" line, with its Undo, on Today while papers are still arriving.
          if (refused) await db.from("vault_mail_items").update({ updated_at: new Date().toISOString() }).eq("item_key", `loop:${from}`).eq("status", "skipped");
          await record({ ...base, item_key: `${id}|${name}|loop:${from}`, status: refused ? "skipped" : "no_deal", note: refused ? "You said this Dotloop deal isn't yours" : HOLD_NOTE });
          await db.from("vault_mail_items").delete().eq("item_key", `${id}|${name}|none`);
          if (refused) out.skipped++; else out.waiting++;
          continue;
        }
      }
      const was = before.get(`${id}|${name}|none`);
      if (was?.status === "skipped" && was.note === CLEARED) continue; // he cleared it from Today
      const pick = own ? dealsForOwnFile(name, subject, matched, was?.side) : dealsForFile(name, matched, was?.side);
      const targets = pick.deals;
      if (!targets.length) { await record({ ...base, item_key: `${id}|${name}|none`, status: "no_deal", note: place.why ?? pick.why }); out.waiting++; continue; }

      try {
        const att = await gmail<{ data: string; size: number }>(token, `/messages/${id}/attachments/${a.body!.attachmentId}`);
        const bytes = Buffer.from(att.data, "base64url");
        if (own && bytes.subarray(0, 1024).indexOf("%PDF-") < 0) { await record({ ...base, item_key: `${id}|${name}|none`, status: "skipped", note: "This file isn't a real PDF" }); out.skipped++; continue; }
        for (const d of targets) {
          const key = `${id}|${name}|${d.id}`;
          if (before.get(key)?.status === "filed") continue;
          const docId = crypto.randomUUID();
          const file = safeFileName(name);
          const path = `${d.id}/${docId}/${file}`;
          const up = await db.storage.from(DOC_BUCKET).upload(path, bytes, { contentType: type, upsert: false });
          if (up.error) throw new Error(`Storage: ${up.error.message}`);
          // Zack's rules (Dec 22): "I'd like for my clients to see anything that I've shared to the
          // vault. That's what it's for." and "Always use the latest document shared as the one they
          // see." Every filed paper is shown to the deal's clients; a newer copy of paperwork already in
          // the folder takes its place, and the old one leaves their view (Zack still has it).
          // Papers from this same email are never copies of each other.
          const [{ data: folder, error: noFolder }, { data: cameIn, error: noDates }] = await Promise.all([
            db.from("deal_documents").select("id,label,visible_to_client,uploaded_at").eq("deal_id", d.id).eq("status", "ready"),
            db.from("vault_mail_items").select("document_id,received_at").eq("deal_id", d.id).eq("status", "filed"),
          ]);
          if (noFolder || noDates) throw new Error("Couldn't read what's already in the folder");
          const older = (folder ?? []).filter((o) => !fromThisEmail.has(o.id));
          const swap = own
            ? replaceWithOwn(name, older, labels[i])
            : { label: labels[i], replaced: older.filter((o) => sameDocument(o.label, labels[i])) };
          // This email may have waited while a newer copy went in. Then the newer one keeps showing.
          const sharedAt = (o: { id: string; uploaded_at?: string | null }) => Date.parse(cameIn?.find((c) => c.document_id === o.id)?.received_at ?? o.uploaded_at ?? "") || 0;
          const late = !!received && swap.replaced.some((o) => sharedAt(o) > Date.parse(received));
          const label = late ? earlier(swap.label) : swap.label, replaced = late ? [] : swap.replaced;
          const ins = await db.from("deal_documents").insert({
            id: docId, deal_id: d.id, category: categoryFor(name), label, file_name: file,
            content_type: type, size_bytes: bytes.length, storage_path: path,
            visible_to_client: !late, status: "ready",
          });
          if (ins.error) { await db.storage.from(DOC_BUCKET).remove([path]); throw new Error(`Saving the file: ${ins.error.message}`); }
          for (const o of replaced) {
            await db.from("deal_documents").update({ visible_to_client: false, label: earlier(o.label) }).eq("id", o.id);
          }
          await record({ ...base, item_key: key, deal_id: d.id, document_id: docId, status: "filed", note: late ? "Filed, but a newer copy is the one the clients see" : replaced.length ? "Filed and shown in place of the earlier copy" : "Filed and shown to the clients" });
          fromThisEmail.add(docId);
          out.filed++;
        }
        await db.from("vault_mail_items").delete().eq("item_key", `${id}|${name}|none`);
        if (from) await db.from("vault_mail_items").delete().eq("item_key", `${id}|${name}|loop:${from}`);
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

  const summary = `Filed ${out.filed}, waiting ${out.waiting}, skipped ${out.skipped}, failed ${out.failed}` + (out.note ? `. ${out.note}` : "") + showings;
  await db.from("vault_mail_settings").update({ last_check_at: new Date().toISOString(), last_result: summary, needs_reconnect: false }).eq("id", 1);
  return out;
}
