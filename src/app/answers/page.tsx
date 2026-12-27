import { redirect } from "next/navigation";
import { must, signedIn, signInCookie, supabaseServer } from "@/lib/supabase-server";
import { PortalTabs } from "@/components/portal-tabs";
import { sellerShowings, showingsInBar } from "@/lib/showings";
import { TrackView } from "@/components/track";
import { toursDeal } from "@/lib/tours-tab";
import { Assistant } from "@/components/assistant";
import { assistantInfo } from "@/lib/assistant/info";
import { canWork, loadSettings } from "@/lib/assistant/settings";
import { homesLoaded } from "@/lib/mls";
import { TOPICS, type TopicKey } from "@/lib/answers";
import AnswersView from "./answers";

export const metadata = { title: "Ask Zack anything · Zack Yother" };

type SP = { topic?: string; q?: string; theme?: string };

// Plain-language answers for clients: search or browse by topic. The same answers feed the "i"
// buttons on the Offers screen. Static content (src/lib/answers.ts), so it loads instantly and
// works the same for every client; only the topic order changes with what they're doing.
export default async function AnswersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const signInUrl = `/login?next=${encodeURIComponent("/answers")}`;
  if (!(await signInCookie())) redirect(signInUrl);
  const sb = await supabaseServer();

  const [{ user, me }, dealRows, { data: firstName }, toursFor] = await Promise.all([
    signedIn(),
    sb.from("deals").select("id,kind,status,stage,mls_number,price,closing_on,is_land,next_deadline_at,next_deadline_label").in("status", ["active", "closed"]).limit(5),
    sb.rpc("my_first_name"),
    toursDeal(sb),
    loadSettings(sb), canWork() ? homesLoaded(sb) : null,
  ]);
  if (!user) redirect(signInUrl);
  const deals = must(dealRows);
  const active = (deals ?? []).filter((d) => d.status === "active");
  const selling = active.some((d) => d.kind === "sell");
  const buying = active.some((d) => d.kind === "buy");
  const sale = active.find((d) => d.kind === "sell");
  const asking = sale ? sellerShowings(sb, sale.id) : null;
  const [shown, helper] = await Promise.all([
    asking,
    me?.role === "agent" ? assistantInfo(sb, { user, page: "answers", client: false, deal: null, preview: true }) : me ? assistantInfo(sb, { user, page: "answers", client: true, deal: sale ?? active[0] ?? deals?.[0] ?? null, showings: asking }) : null,
  ]);
  const showings = !!sale && showingsInBar(sale, shown);
  const closedOnly = !!deals?.length && !active.length;

  // Their own situation first: a seller sees Selling and Offers on top, a past client sees
  // After you move in first. Everything else keeps its usual order.
  const first: TopicKey[] = closedOnly ? ["after"] : selling ? ["selling", "offers"] : buying ? ["buying", "offers"] : [];
  const order = [...first, ...TOPICS.map((t) => t.key).filter((k) => !first.includes(k))];

  const topic = TOPICS.some((t) => t.key === sp.topic) ? (sp.topic as TopicKey) : null;
  const theme = sp.theme === "dark" || sp.theme === "light" ? sp.theme : undefined;

  return (
    <AnswersView
      order={order}
      initialTopic={topic}
      initialQuery={(sp.q ?? "").slice(0, 80)}
      theme={theme}
      firstName={(firstName as string | null) ?? null}
      tabs={<><PortalTabs current="answers" selling={selling} showings={showings} tours={me?.role !== "agent" && toursFor} hasDeal={!!deals?.length} /><TrackView action="answers" />{helper && <Assistant info={helper} />}</>}
    />
  );
}
