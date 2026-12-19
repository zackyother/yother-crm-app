"use client";
import { useActionState } from "react";
import { inviteDealClients, type InviteState } from "./invite-actions";

const LABEL: Record<string, string> = { sent: "Texted", test: "Test only", ready: "Email ready", skipped: "Needs you" };

// One Invite button per deal. Each client gets their own link and their own code.
export function InviteButton({ dealId, count, last }: { dealId: string; count: number; last: { name: string; status: string; when: string; detail: string | null }[] }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteDealClients, null);
  return (
    <div className="invite">
      <form action={action} className="inline-actions">
        <input type="hidden" name="deal_id" value={dealId} />
        <button disabled={pending || !count}>{pending ? "Inviting…" : count > 1 ? `Invite all ${count}` : "Invite"}</button>
        <span className="muted">Each client gets their own sign-in link by text (if opted in) or by email. Nothing goes out until you tap.</span>
      </form>
      {state?.results?.length ? (
        <ul className="rows">
          {state.results.map((r) => (
            <li key={r.contactId}>
              <span><b>{r.name}</b> <span className="muted">{r.detail}</span></span>
              <span className={`tag ${r.status === "skipped" ? "tag-warn" : ""}`}>{LABEL[r.status]}</span>
              {r.mailto && <a className="btn-sm" href={r.mailto}>Email</a>}
            </li>
          ))}
        </ul>
      ) : last.length ? (
        <p className="muted">Last invite: {last.map((l) => `${l.name} (${LABEL[l.status] ?? l.status}, ${l.when})`).join(" · ")}</p>
      ) : null}
    </div>
  );
}
