import { greeting } from "../deal/card-bits";
import Link from "next/link";
import { requireAgent } from "@/lib/supabase-server";
import { centralToday, showCentral } from "@/lib/time";
import { DotloopWaiting, loopsWaiting } from "./dotloop-waiting";
import { dismissVaultItem, markConnectHandled, markQuestionHandled, pickPaperSide } from "./connect-actions";
import { NEW_ADDRESS } from "@/lib/sold";
import { SIDE_NOTE } from "@/lib/vault-rules";
import { backupReady } from "@/lib/backup";
import { FeedbackReview, feedbackOf, SHOWING_COLS, type ShowingRow } from "./showings/showings-panel";

// Today: who's due for a touch, open deals, and new texts. Mirrors the Claude CRM's Today tab.
export default async function Today() {
  const { sb, agent } = await requireAgent();
  if (!agent) return null; // the layout sends anyone else away
  const today = centralToday();
  const [{ data: due }, { data: deals }, { data: inbox }, { data: leads }, { data: backups }, { data: asks }, { data: papers }] = await Promise.all([
    sb.from("contacts").select("id,name,tier,next_touch,phone").lte("next_touch", today).order("next_touch").limit(25),
    sb.from("deals").select("id,address,stage,next_deadline_label,next_deadline_at").eq("status", "active").order("next_deadline_at"),
    sb.from("messages").select("id,body,created_at,from_phone,contacts(name)").eq("direction", "in").order("created_at", { ascending: false }).limit(10),
    sb.from("connect_requests").select("id,name,interest,note,wants_texts,matched_existing,contact_id,created_at").is("handled_at", null).order("created_at", { ascending: false }).limit(25),
    sb.from("backup_runs").select("status,started_at").order("started_at", { ascending: false }).limit(5),
    sb.from("home_questions").select("id,kind,body,address,listing_key,created_at,contact_id,contacts(name,phone)").is("handled_at", null).order("created_at", { ascending: false }).limit(25),
    sb.from("vault_mail_items").select("*").in("status", ["no_deal", "failed"]).not("item_key", "like", "loop:%").not("item_key", "like", "%|loop:%").order("received_at", { ascending: false }).limit(25),
  ]);
  // Agents' feedback on Zack's listings that he hasn't read yet, and ShowingTime emails that couldn't be read.
  const [{ data: showings }, { count: unread }] = await Promise.all([
    sb.from("listing_showings").select(`${SHOWING_COLS.replace("showing_feedback(", "showing_feedback!inner(")},deals(address)`).eq("showing_feedback.review", "new").order("starts_at", { ascending: false }).limit(25),
    sb.from("showing_mail").select("message_id", { count: "exact", head: true }).eq("status", "failed"),
  ]);
  const waiting = await loopsWaiting(sb);
  const feedback = ((showings ?? []) as unknown as (ShowingRow & { deals: { address: string | null } | null })[]).filter(feedbackOf);
  // Only speaks up when the nightly backup needs a look (failed, or nothing in 30 hours).
  const lastOk = backups?.find((b) => b.status === "ok");
  const backupIssue = backupReady() && (backups?.[0]?.status === "failed"
    || (lastOk ? Date.now() - new Date(lastOk.started_at).getTime() > 30 * 3600000 : (backups?.length ?? 0) > 0));
  const why = { buying: "Buying", selling: "Selling", other: "Something else" } as Record<string, string>;
  const when = new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "America/Chicago" });
  return (
    <>
      <p className="muted">{when}</p>
      <h1>{greeting()}, Zack</h1>
      <div className="tiles">
        <div><b>{due?.length ?? 0}</b><span>Due for a touch</span></div>
        <div><b>{deals?.length ?? 0}</b><span>Active deals</span></div>
        <div><b>{inbox?.length ?? 0}</b><span>New texts</span></div>
      </div>
      {backupIssue && (
        <p className="card warn"><b>Your nightly backup needs a look.</b> <Link href="/console/backups">Open Backups</Link></p>
      )}
      <DotloopWaiting {...waiting} />
      {!!leads?.length && (<>
        <h2>New from your sign-in page <span className="tag">{leads.length}</span></h2>
        <ul className="rows">{leads.map((l) => (
          <li key={l.id}>
            <span><a href={`/console/contacts?id=${l.contact_id}`}>{l.name}</a> <span className="muted">{why[l.interest] ?? l.interest}{l.matched_existing ? " · already in your CRM (note added)" : " · new lead"}{l.wants_texts ? " · asked for texts" : ""}</span>{l.note && <><br /><span className="muted">&ldquo;{l.note}&rdquo;</span></>}</span>
            <span className="muted">{showCentral(l.created_at)}</span>
            <form action={markConnectHandled}><input type="hidden" name="id" value={l.id} /><button className="link">Done</button></form>
          </li>
        ))}</ul>
      </>)}
      {!!asks?.length && (<>
        <h2>From your clients <span className="tag">{asks.length}</span></h2>
        <ul className="rows">{asks.map((q) => {
          const who = q.contacts as unknown as { name: string; phone: string | null } | null;
          // Sending a questionnaire or wish list lands here too (save_client_form); the answers are on the deal.
          const form = /^(Sent you|Updated) their (property questionnaire|home wish list)/.test(q.body);
          const moved = NEW_ADDRESS.test(q.body);
          return (
            <li key={q.id}>
              <span><a href={`/console/contacts?id=${q.contact_id}`}>{who?.name ?? "Client"}</a> <span className="muted">{form || moved ? "" : q.kind === "tour" ? "wants a tour" : q.kind === "offer" ? <b>wants to start an offer</b> : "asked"}{q.address ? <> · {q.listing_key ? <a href={`/homes/${encodeURIComponent(q.listing_key)}`}>{q.address}</a> : q.address}</> : ""}</span><br /><span className="muted">{form ? <>{q.body} <Link href="/console/deals">Open Deals</Link></> : moved ? q.body : <>&ldquo;{q.body}&rdquo;</>}</span></span>
              <span className="muted">{showCentral(q.created_at)}</span>
              <form action={markQuestionHandled}><input type="hidden" name="id" value={q.id} /><button className="link">Done</button></form>
            </li>
          );
        })}</ul>
      </>)}
      {feedback.length > 0 && (<>
        <h2>Showing feedback to read <span className="tag">{feedback.length}</span></h2>
        <ul className="sf-list">{feedback.map((s) => <FeedbackReview key={s.id} s={s} address={s.deals?.address?.split(",")[0]} />)}</ul>
      </>)}
      {!!unread && <p className="card warn"><b>{unread} ShowingTime email{unread === 1 ? "" : "s"} couldn&rsquo;t be read.</b> Check ShowingTime for those showings, and tell Claude so it can be fixed.</p>}
      {!!papers?.length && (<>
        <h2>Papers not filed yet <span className="tag">{papers.length}</span></h2>
        <ul className="rows">{papers.map((p) => (
          <li key={p.id} className="paper-row">
            <span>{p.attachment_name}<br /><span className="muted">{p.note}{p.subject ? <> · &ldquo;{p.subject}&rdquo;</> : ""}</span>
              {p.note === SIDE_NOTE && (
                <span className="side-pick"><span>{p.side ? "Files within 15 minutes to:" : "Who should see it?"}</span>{([["sell", "Seller"], ["buy", "Buyer"], ["both", "Both"]] as const).map(([side, label]) => (
                  <form action={pickPaperSide} key={side}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="side" value={side} /><button aria-pressed={p.side === side}>{label}</button></form>
                ))}</span>
              )}</span>
            <span className="muted">{p.received_at ? showCentral(p.received_at) : ""}</span>
            <form action={dismissVaultItem}><input type="hidden" name="id" value={p.id} /><button className="link">Done</button></form>
          </li>
        ))}</ul>
      </>)}
      <h2>Stay in touch today</h2>
      <ul className="rows">{due?.map((c) => (
        <li key={c.id}><Link href={`/console/contacts?id=${c.id}`}>{c.name}</Link><span className="tag">{c.tier ?? "–"}</span><span className="muted">{c.next_touch}</span></li>
      ))}</ul>
      <h2>Deals</h2>
      <ul className="rows">{deals?.map((d) => (
        <li key={d.id}><span>{d.address}</span><span className="tag">Step {d.stage} of 6</span><span className="muted">{d.next_deadline_label}</span></li>
      ))}</ul>
      <h2>Latest texts</h2>
      <ul className="rows">{inbox?.map((m) => (
        <li key={m.id}><span>{(m.contacts as unknown as { name: string } | null)?.name ?? `Unknown number${m.from_phone ? ` ${m.from_phone}` : ""}`}</span><span>{m.body}</span></li>
      ))}</ul>
    </>
  );
}
