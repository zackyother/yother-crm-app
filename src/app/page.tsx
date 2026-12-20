import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/supabase-server";
import { signupOpen } from "@/lib/staging";

export default async function Home() {
  const { user, agent } = await requireAgent();
  if (!user) redirect("/login");
  if (agent) redirect("/console");
  if (!signupOpen()) redirect("/deal");
  // A login with no client account yet (made its own account, then left before /welcome finished).
  const { sb } = await requireAgent();
  const { data: profile } = await sb.from("profiles").select("id").eq("id", user.id).maybeSingle();
  redirect(profile ? "/deal" : "/welcome");
}
