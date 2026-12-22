import { notFound } from "next/navigation";
import { isStaging } from "@/lib/staging";
import { Conversations, type Convo } from "@/app/console/messages/conversations";

// Test site only: the console's Messages screen with made-up texts, to check its layout without signing in.
export default async function DevMessages({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  if (!isStaging()) notFound();
  const ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
  const convos: Convo[] = [
    { key: "c-1", contactId: "1", name: "Sample: Avery Adams", phone: "2565550101", unknown: false, blocked: null, draft: { id: "d1", body: "Yes, the appraiser needs the house empty from 10 to noon. I'll text you when they're done." },
      msgs: [{ id: "a", d: "out", b: "Hi Avery, the buyer's inspection is set for Tuesday at 10. I'll send the report when it lands.", s: "delivered", t: ago(50), at: null },
        { id: "b", d: "in", b: "Sounds good, thanks Zack!", s: "received", t: ago(49.5), at: null },
        { id: "c", d: "in", b: "Perfect. Do we need to be out of the house Saturday for the appraisal too?", s: "received", t: ago(0.4), at: null }] },
    { key: "n-2565550147", contactId: null, name: "Unknown number", phone: "+12565550147", unknown: true, blocked: null, draft: null,
      msgs: [{ id: "d", d: "in", b: "Hi, is the house on Monte Sano still for sale?", s: "received", t: ago(1.2), at: null }] },
    { key: "c-3", contactId: "3", name: "Sample: Casey Dalton", phone: "2565550103", unknown: false, blocked: "They texted STOP, so texts to them are off until they text START.", draft: null,
      msgs: [{ id: "e", d: "out", b: "Happy home anniversary, Casey!", s: "delivered", t: ago(80), at: null }, { id: "f", d: "in", b: "STOP", s: "received", t: ago(79), at: null }] },
  ];
  return <div className="console" style={{ display: "block" }}><section><h1>Messages</h1><Conversations convos={convos} initial={c ?? null} /></section></div>;
}
