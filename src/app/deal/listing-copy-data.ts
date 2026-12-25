import { redirect } from "next/navigation";
import { cleanAnswers, type Answers } from "@/lib/forms";
import { readCopy, type ListingCopy } from "@/lib/listing-copy";
import { getMlsSettings } from "@/lib/mls";
import { who, type Who } from "@/lib/snap-wording";
import { supabaseServer } from "@/lib/supabase-server";

const ID = /^[0-9a-f-]{36}$/i;
type SB = Awaited<ReturnType<typeof supabaseServer>>;

// The listing record for one deal, or null when this database doesn't have it yet (then the cards
// and links stay off, like the questionnaire's did).
export async function listingCopy(sb: SB, dealId: string): Promise<ListingCopy | null> {
  const { data, error } = await sb.from("deals").select("listing_copy").eq("id", dealId).maybeSingle();
  return error || !data ? null : readCopy(data.listing_copy);
}

export type CopyPage = {
  sb: SB; deal: { id: string; address: string | null; price: number | null; photo_url: string | null; is_land: boolean | null };
  copy: ListingCopy; answers: Answers; formSent: boolean; agent: boolean; as: string | null; back: string; link: (path: string) => string; w: Who; firstName: string | null;
};

// Shared by the two screens (description, approve). Only a sale that isn't listed yet has them, and
// the database only returns the person's own deals. The agent sees them read only.
export async function openCopyPage(sp: { deal?: string; as?: string }): Promise<CopyPage> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login?next=/deal");
  if (!sp.deal || !ID.test(sp.deal)) redirect("/deal");
  const [{ data: deal }, { data: me }, copy, { data: form }, settings, { data: firstName }] = await Promise.all([
    sb.from("deals").select("id,kind,status,stage,listing_key,address,price,photo_url,is_land").eq("id", sp.deal).maybeSingle(),
    sb.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    listingCopy(sb, sp.deal),
    sb.from("client_forms").select("answers,submitted_at").eq("deal_id", sp.deal).eq("kind", "sell").maybeSingle(),
    getMlsSettings(sb),
    sb.rpc("my_first_name"),
  ]);
  const agent = me?.role === "agent";
  const as = agent && sp.as && ID.test(sp.as) ? sp.as : null;
  const link = (path: string) => `${path}?deal=${sp.deal}${as ? `&as=${as}` : ""}`;
  if (!deal || !copy) redirect("/deal");
  if (deal.kind !== "sell" || deal.status !== "active" || deal.stage !== 1 || deal.listing_key) redirect(link("/deal"));
  return { sb, deal, copy, answers: cleanAnswers("sell", form?.answers), formSent: !!form?.submitted_at, agent, as, back: link("/deal"), link, w: who(settings), firstName: firstName as string | null };
}
