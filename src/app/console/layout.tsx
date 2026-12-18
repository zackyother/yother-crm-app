import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/supabase-server";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const { user, agent } = await requireAgent();
  if (!user) redirect("/login");
  if (!agent) redirect("/deal");
  return (
    <div className="console">
      <nav>
        <p className="brand">Yother Realty</p>
        <Link href="/console">Today</Link>
        <Link href="/console/contacts">Contacts</Link>
        <span className="soon">Listings</span>
        <span className="soon">Buyers</span>
        <span className="soon">Messages</span>
        <span className="soon">Reports</span>
      </nav>
      <section>{children}</section>
    </div>
  );
}
