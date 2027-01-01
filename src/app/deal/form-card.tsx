import Link from "next/link";
import type { supabaseServer } from "@/lib/supabase-server";
import { cleanAnswers, FORM, visibleSteps, type FormKind } from "@/lib/forms";
import { Icon, ICON } from "./card-bits";
import { NextRow } from "./stage-cards";

type SB = Awaited<ReturnType<typeof supabaseServer>>;
// `pre` is a buyer's own answer to "Are you pre-approved?"
export type FormState = { started: boolean; sentAt: string | null; page: number; pages: number; pre: string | null };

// Where the client is with their questionnaire. Null when this database doesn't have the
// questionnaire table yet, so the card stays off until the live database gets it.
export async function formState(sb: SB, dealId: string, kind: FormKind): Promise<FormState | null> {
  const { data, error } = await sb.from("client_forms").select("answers,step,submitted_at").eq("deal_id", dealId).eq("kind", kind).maybeSingle();
  if (error) return null;
  const said = cleanAnswers(kind, data?.answers), pages = visibleSteps(kind, said).length;
  return { started: !!data, sentAt: (data?.submitted_at as string | null) ?? null, page: Math.min((data?.step ?? 0) + 1, pages), pages, pre: typeof said.pre === "string" ? said.pre : null };
}

// The prototype's to-do card on Home: a seller's property questionnaire while getting ready, a
// buyer's wish list while searching. Shows how far they got, and turns into a quiet "sent" row.
export function FormCard({ kind, state, href, quiet = false }: { kind: FormKind; state: FormState; href: string; quiet?: boolean }) {
  const title = kind === "sell" ? "Tell Zack about your home" : "Tell Zack what you’re looking for";
  if (state.sentAt) {
    return (
      <Link href={href} className="p-card ak-card fc-card is-sent">
        <span className="c-journey-ic"><Icon d={ICON.check} /></span>
        <span><b>{FORM[kind].title}</b><span className="p-sub">Sent to Zack {new Date(state.sentAt).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })} · review or change it</span></span>
        <span aria-hidden="true" className="ak-card-go">›</span>
      </Link>
    );
  }
  if (quiet) return <NextRow icon={ICON.home} title={title} sub={state.started ? `Step ${state.page} of ${state.pages}. Your answers are saved.` : FORM[kind].sub} href={href} />;
  return (
    <section className="p-card fc-card" aria-labelledby="fc-h">
      <div className="fc-top">
        <span className="c-journey-ic"><Icon d={kind === "sell" ? ICON.home : ICON.search} /></span>
        <div><span className="c-kicker">Your next step</span><h2 id="fc-h">{title}</h2><span className="p-sub">{FORM[kind].sub}</span></div>
      </div>
      {state.started && (
        <div className="fc-prog">
          <div className="fc-bar"><span style={{ width: `${Math.round((state.page / state.pages) * 100)}%` }} /></div>
          <span className="p-sub">Step {state.page} of {state.pages}. Your answers are saved.</span>
        </div>
      )}
      <Link className="p-btn fc-go" href={href}>{state.started ? "Pick up where you left off" : "Get started"}</Link>
    </section>
  );
}
