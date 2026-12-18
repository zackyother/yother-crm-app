import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/supabase-server";

export default async function Home() {
  const { user, agent } = await requireAgent();
  if (!user) redirect("/login");
  redirect(agent ? "/console" : "/deal");
}
