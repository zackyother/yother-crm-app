import { supabaseServer } from "@/lib/supabase-server";
import { PersonalSignup } from "./personal-form";

export const dynamic = "force-dynamic";

// A client's personal sign-up link (Zack, Dec 22: "Build personal links for current clients and keep
// the other one for people who are just coming into my database"). Their name and cell are already
// on their contact card, so all they do is agree and tap. The page shows only their first name and
// the last 4 digits of the cell.
export default async function PersonalSignupPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const sb = await supabaseServer();
  const { data } = await sb.rpc("signup_link_info", { p_token: token });
  const row = (data as { first_name: string; phone_last4: string }[] | null)?.[0] ?? null;
  return <PersonalSignup token={token} first={row?.first_name ?? null} last4={row?.phone_last4 ?? null} />;
}
