import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { signupOpen } from "@/lib/staging";

// Where a brand-new account lands after typing its code (or tapping the link in the email).
// Turns the login into a client account (a Lead in Zack's CRM, on his Today list), then opens
// home search with a welcome. Someone who already has an account just goes to their page.
export default async function Welcome() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  if (!signupOpen()) redirect("/deal");
  const { data: result, error } = await sb.rpc("claim_self_signup", { p_name: null, p_interest: null });
  if (error) redirect("/homes");
  if (result === "exists") redirect("/");
  redirect("/homes?welcome=1");
}
