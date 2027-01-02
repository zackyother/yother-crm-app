import { findAnswer, forAgent } from "@/lib/answers";
import { InfoTip } from "./info-tip";

// A small "i" that opens one of the Ask Zack anything answers, by its id. The title is the question.
// Nothing shows if the answer is ever taken out. Draw it on the server and hand it to a client component,
// so the whole answers list stays out of that page's code.
export function AnswerTip({ id, agent = "Zack", fine }: { id: string; agent?: string; fine?: string }) {
  const a = findAnswer(id);
  if (!a) return null;
  const q = forAgent(a.q, agent);
  return <InfoTip label={q} name={q} title={q} lines={(a.short ?? a.a).map((l) => forAgent(l, agent))} answerId={a.id} topic={a.topic} fine={fine} ask={`Hi ${agent}, about "${q}": `} />;
}
