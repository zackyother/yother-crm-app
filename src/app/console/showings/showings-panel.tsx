import { mayBePrivate } from "@/lib/showing-rules";
import { showCentral } from "@/lib/time";
import { reviewFeedback, setNotShown, setShowShowings } from "./actions";

export type FeedbackRow = {
  showing_id: string; interest: string | null; experience: string | null; price_opinion: string | null; rating: number | null;
  comment: string | null; received_at: string; review: "new" | "shared" | "hidden"; seller_comment: string | null;
};
export type ShowingRow = {
  id: string; deal_id: string; starts_at: string; status: "requested" | "confirmed" | "cancelled" | "declined"; not_shown: boolean;
  agent_name: string | null; agent_office: string | null; origin: string; showing_feedback: FeedbackRow | FeedbackRow[] | null;
};
export const SHOWING_COLS = "id,deal_id,starts_at,status,not_shown,agent_name,agent_office,origin,showing_feedback(showing_id,interest,experience,price_opinion,rating,comment,received_at,review,seller_comment)";
export const feedbackOf = (s: ShowingRow): FeedbackRow | null => (Array.isArray(s.showing_feedback) ? s.showing_feedback[0] : s.showing_feedback) ?? null;

const answers = (f: FeedbackRow) => [f.interest && `Interested? ${f.interest}`, f.price_opinion && `Price: ${f.price_opinion}`, f.experience && `Showing: ${f.experience}`, f.rating && `Rating: ${f.rating} of 5`].filter(Boolean).join(" · ");
const who = (s: ShowingRow) => [s.agent_name, s.agent_office].filter(Boolean).join(", ") || "Agent not named yet";

// One piece of feedback for Zack to read: what the agent wrote, then the seller's version he can
// change. Sharing is always his press.
export function FeedbackReview({ s, address }: { s: ShowingRow; address?: string | null }) {
  const f = feedbackOf(s);
  if (!f) return null;
  // A comment that looks private isn't filled in for him, so one press can't pass it on as written.
  // Wording he already wrote comes back when he takes it back or looks again.
  const wary = mayBePrivate(f.comment) && !f.seller_comment;
  return (
    <li className="sf">
      <div className="sf-head"><b>{address ?? showCentral(s.starts_at)}</b><span className="muted">{address ? `${showCentral(s.starts_at)} · ` : ""}{who(s)}</span></div>
      <p className="sf-ans">{answers(f)}</p>
      {f.comment ? <blockquote>{f.comment}</blockquote> : <p className="muted">No comment, just the answers above.</p>}
      {f.review === "shared" ? (
        <form action={reviewFeedback.bind(null, "new")} className="sf-act">
          <input type="hidden" name="id" value={s.id} />
          <p className="sf-state">{f.seller_comment ? <>The seller sees: &ldquo;{f.seller_comment}&rdquo;</> : "The seller sees the answers, with no comment."}</p>
          <button className="link">Take it back</button>
        </form>
      ) : f.review === "hidden" ? (
        <form action={reviewFeedback.bind(null, "new")} className="sf-act">
          <input type="hidden" name="id" value={s.id} />
          <p className="sf-state">Private. The seller doesn&rsquo;t see that feedback came in.</p>
          <button className="link">Look again</button>
        </form>
      ) : (
        <form>
          <input type="hidden" name="id" value={s.id} />
          {wary && <p className="sf-warn">This may say something private about the buyer, so the box below starts empty. Write it without that part, or share just the answers.</p>}
          <label>What the seller will read<textarea name="comment" rows={3} maxLength={1500} defaultValue={f.seller_comment ?? (wary ? "" : f.comment ?? "")} placeholder="Leave this empty to share only the answers" /></label>
          <div className="sf-act"><button formAction={reviewFeedback.bind(null, "shared")}>Share with seller</button><button className="secondary" formAction={reviewFeedback.bind(null, "hidden")}>Keep private</button></div>
        </form>
      )}
    </li>
  );
}

const STATE = { requested: "Waiting to be confirmed", confirmed: "", cancelled: "Cancelled", declined: "Declined" };

// Everything about one listing's showings, for Zack. Agents' names stay on this side.
export function ShowingsPanel({ rows, dealId, shown }: { rows: ShowingRow[]; dealId: string; shown: boolean }) {
  const now = Date.now();
  const list = [...rows].sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  const counted = list.filter((s) => s.status === "confirmed" && !s.not_shown);
  const past = counted.filter((s) => new Date(s.starts_at).getTime() <= now).length;
  const fb = list.filter(feedbackOf);
  const fresh = fb.filter((s) => feedbackOf(s)!.review === "new"), read = fb.filter((s) => feedbackOf(s)!.review !== "new");
  return (
    <div className="showings">
      <h3>Showings {list.some((s) => s.origin === "sample") && <span className="tag">sample</span>}{fresh.length > 0 && <span className="tag tag-warn">{fresh.length} to read</span>}</h3>
      {list.length ? (<>
        <p className="muted"><b>{past}</b> so far, {counted.length - past} coming up, {fb.length} with feedback. Cancelled and declined ones don&rsquo;t count.</p>
        {fresh.length > 0 && <ul className="sf-list">{fresh.map((s) => <FeedbackReview key={s.id} s={s} />)}</ul>}
        <details>
          <summary>Every showing ({list.length})</summary>
          <ul className="rows">
            {list.map((s) => (
              <li key={s.id}>
                <span className={s.status === "confirmed" && !s.not_shown ? "" : "muted"}>{showCentral(s.starts_at)}<br /><span className="muted">{who(s)}</span></span>
                {(STATE[s.status] || s.not_shown) && <span className="tag">{s.not_shown ? "Didn’t happen" : STATE[s.status]}</span>}
                {s.status === "confirmed" && new Date(s.starts_at).getTime() <= now && (
                  <form action={setNotShown}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="not_shown" value={s.not_shown ? "0" : "1"} /><button className="link">{s.not_shown ? "It did happen" : "Didn’t happen"}</button></form>
                )}
              </li>
            ))}
          </ul>
        </details>
        {read.length > 0 && <details><summary>Feedback you&rsquo;ve read ({read.length})</summary><ul className="sf-list">{read.map((s) => <FeedbackReview key={s.id} s={s} />)}</ul></details>}
      </>) : <p className="muted">None yet. ShowingTime&rsquo;s emails fill this in, matched by MLS number or address.</p>}
      <form action={setShowShowings} className="inline">
        <input type="hidden" name="deal_id" value={dealId} /><input type="hidden" name="show" value={shown ? "0" : "1"} />
        <span className="muted">{shown ? "The seller sees the count and dates, and the feedback you share." : "Hidden from the seller."}</span> <button className="link">{shown ? "Hide from seller" : "Show to seller"}</button>
      </form>
    </div>
  );
}
