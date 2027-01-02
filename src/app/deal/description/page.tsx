import { COPY, listingApproved, listingReady, starterFrom, workingText } from "@/lib/listing-copy";
import { say } from "@/lib/snap-wording";
import { openCopyPage } from "../listing-copy-data";
import { AnswerTip } from "../answer-tip";
import { CopyShell } from "../copy-head";
import { DescriptionEditor } from "./editor";

export const metadata = { title: "Listing description" };

// A seller's listing description (prototype "description"). They can write a first draft, the agent
// sends a version with suggestions, and nothing is used until they approve it.
export default async function Description({ searchParams }: { searchParams: Promise<{ deal?: string; as?: string; theme?: string }> }) {
  const sp = await searchParams;
  const p = await openCopyPage(sp);
  const price = p.deal.price == null ? null : Number(p.deal.price);
  const next = listingApproved(p.copy, price) ? "done" as const : listingReady(p.copy, price) ? "ask" as const : "wait" as const;
  return (
    <CopyShell p={p} theme={sp.theme} title={COPY.title} sub={say(p.copy.agent ? COPY.subApprove : COPY.subWrite, p.w)}>
      <DescriptionEditor key={p.copy.agent?.at ?? "none"} deal={p.deal.id} copy={p.copy} start={workingText(p.copy)} starter={starterFrom(p.answers)} who={p.w} back={p.back} next={next} approveHref={p.link("/deal/approve")} readOnly={p.agent} help={<AnswerTip id="listing-words" agent={p.w.agent} />} />
    </CopyShell>
  );
}
