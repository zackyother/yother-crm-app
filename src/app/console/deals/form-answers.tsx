import { cleanAnswers, isBlank, showAnswer, visibleFields, visibleSteps, worthALook, type FormKind } from "@/lib/forms";
import { showCentral } from "@/lib/time";

export type FormRow = { kind: string; answers: unknown; step: number; submitted_at: string | null; updated_at: string };

// What a client told Zack in their questionnaire or wish list, in the order they were asked, with
// anything that needs a closer look on top. Questions they skipped are counted, not listed.
export function FormAnswers({ dealId, kind, row }: { dealId: string; kind: FormKind; row?: FormRow }) {
  const name = kind === "sell" ? "Property questionnaire" : "Home wish list";
  const preview = <a href={`/deal/questionnaire?deal=${dealId}`} target="_blank" rel="noopener">See what they see</a>;
  if (!row) return (<><h3>{name} <span className="muted">· not started</span></h3><p className="muted">Your client fills this in on their page. {preview}</p></>);
  const a = cleanAnswers(kind, row.answers);
  const steps = visibleSteps(kind, a);
  const fields = steps.flatMap((s) => visibleFields(s, a));
  const answered = fields.filter((f) => !isBlank(a[f.k])).length;
  const look = kind === "sell" ? worthALook(a) : [];
  const changed = row.submitted_at && new Date(row.updated_at).getTime() - new Date(row.submitted_at).getTime() > 1000;
  return (<>
    <h3>{name} <span className="muted">· {row.submitted_at ? `sent ${showCentral(row.submitted_at)}` : `in progress, step ${Math.min(row.step + 1, steps.length)} of ${steps.length}`}</span></h3>
    {changed && <p className="muted">They&rsquo;ve changed answers since sending it, last on {showCentral(row.updated_at)}.</p>}
    <details className="fa">
      <summary>Read their answers ({answered} of {fields.length})</summary>
      {!!look.length && <div className="fa-look"><b>Worth a look</b><ul>{look.map((l) => <li key={l}>{l}</li>)}</ul></div>}
      {steps.map((s) => {
        const got = visibleFields(s, a).filter((f) => !isBlank(a[f.k]));
        return got.length ? (
          <div key={s.t}><h4>{s.t}</h4><dl>{got.map((f) => <div key={f.k}><dt>{f.l}</dt><dd>{showAnswer(f, a[f.k])}</dd></div>)}</dl></div>
        ) : null;
      })}
      <p className="muted">{preview}</p>
    </details>
  </>);
}
