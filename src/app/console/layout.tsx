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
        <Link href="/console/deals">Deals</Link>
        <Link href="/console/listings">Listings</Link>
        <Link href="/console/buyers">Buyers</Link>
        <Link href="/console/messages">Messages</Link>
        <span className="soon">Reports</span>
      </nav>
      <section>{children}</section>
    </div>
  );
}
