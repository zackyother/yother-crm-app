import { ConsoleNav } from "./console-nav";
import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/supabase-server";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const { user, agent } = await requireAgent();
  if (!user) redirect("/login");
  if (!agent) redirect("/deal");
  return (
    <div className="console">
      <ConsoleNav />
      <section>{children}</section>
    </div>
  );
}
