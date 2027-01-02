import Link from "next/link";
import { redirect } from "next/navigation";
import { signedIn, signInCookie, supabaseServer } from "@/lib/supabase-server";
import { criteriaToQuery, homesLoaded } from "@/lib/mls";
import { cleanAnswers, FORM, visibleSteps, wishToCriteria, type Answers, type FormKind } from "@/lib/forms";
import { Avatar, dashboardName, Icon, isSearchPlaceholder, splitAddress } from "../card-bits";
import { findAnswer } from "@/lib/answers";
import { Wizard, type Help } from "./wizard";
import { TrackView } from "@/components/track";

export const metadata = { title: "Tell Zack · Zack Yother" };

type SP = { deal?: string; as?: string; theme?: string };
const ID = /^[0-9a-f-]{36}$/i;

// A seller's property questionnaire or a buyer's wish list (prototype "intake" / "bintake"), one
// short page at a time. Which one depends on the deal. The database only returns the person's own
// deals; Zack's sign-in sees it read only.
export default async function Questionnaire({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  if (!(await signInCookie())) redirect("/login?next=/deal");
  if (!sp.deal || !ID.test(sp.deal)) redirect("/deal");
  const sb = await supabaseServer();

  const [{ user, me }, { data: deal }, { data: forms, error }, { data: firstName }, inventory] = await Promise.all([
    signedIn(),
    sb.from("deals").select("id,kind,status,address,is_land").eq("id", sp.deal).maybeSingle(),
    sb.from("client_forms").select("kind,answers,step,submitted_at").eq("deal_id", sp.deal),
    sb.rpc("my_first_name"),
    homesLoaded(sb),
  ]);
  if (!user) redirect("/login?next=/deal");
  const agent = me?.role === "agent";
  const as = agent && sp.as && ID.test(sp.as) ? sp.as : null;
  const back = `/deal?deal=${sp.deal}${as ? `&as=${as}` : ""}`;
  if (!deal || deal.status !== "active") redirect("/deal");
  const kind: FormKind = deal.kind === "buy" ? "buy" : "sell";

  if (error) redirect(back);   // the table isn't in this database yet
  const form = forms.find((f) => f.kind === kind);
  const hasHomes = kind === "buy" && inventory > 0;

  // What Zack already has on the deal is filled in, so nobody types their address twice.
  const start: Answers = {};
  if (kind === "sell" && !isSearchPlaceholder(deal.address)) {
    const [street, town] = splitAddress(deal.address);
    start.addr = street;
    start.city = town.split(",")[0]?.trim() ?? "";
    start.zip = town.match(/\b\d{5}\b/)?.[0] ?? "";
    if (deal.is_land) start.ptype = "Land";
  }
  const answers = { ...start, ...cleanAnswers(kind, form?.answers) };
  const total = visibleSteps(kind, answers).length;
  const theme = sp.theme === "dark" || sp.theme === "light" ? sp.theme : undefined;

  return (
    <div className="p-shell q-shell" data-theme={theme}>
      {!agent && <TrackView action="form" deal={deal.id} />}
      {agent && <div className="c-viewas" role="note"><span><b>Preview</b> · read only, nothing is saved</span><Link href={as ? back : "/console/deals"}>Back</Link></div>}
      <header className="p-head q-head">
        <Link href={back} className="q-back" aria-label="Back to your dashboard"><Icon d="M15 5l-7 7 7 7" size={22} /></Link>
        <div className="q-ttl"><span className="c-kicker">{agent ? "Client view" : dashboardName(firstName as string | null)}</span><h1>{FORM[kind].title}</h1></div>
        <Avatar size="sm" />
      </header>
      <Wizard
        deal={deal.id} kind={kind} initial={answers} prefilled={form ? [] : Object.keys(start)}
        startAt={form && !form.submitted_at ? Math.min(form.step ?? 0, total - 1) : 0}
        sentAt={form?.submitted_at ?? null} back={back} readOnly={agent}
        matches={hasHomes && form?.submitted_at ? `/homes?${criteriaToQuery(wishToCriteria(answers)).toString()}` : null}
        hasHomes={hasHomes} help={helpFor(kind)}
      />
    </div>
  );
}

// The answer behind each small "i" on this form.
function helpFor(kind: FormKind): Help {
  const tips = FORM[kind].steps.flatMap((s) => [s.tip, ...s.f.map((f) => f.tip)]);
  return Object.fromEntries(tips.flatMap((t) => { const a = t && findAnswer(t.id); return a ? [[a.id, { q: a.q, lines: a.short ?? a.a }]] : []; }));
}
