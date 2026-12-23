import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/supabase-server";
import { isStaging, signupOpen } from "@/lib/staging";
import { Landing } from "./landing";

// The site root works on any domain (yother-crm-app.vercel.app, yotherrealty.com).
// Signed out: the public front door. Signed in: straight to the console or the client's page.
// The Home Screen app opens "/?app=1" and goes to sign-in instead of the front door.
export const metadata: Metadata = {
  title: "Zack Yother · Huntsville Real Estate · Capstone Realty",
  description: "Buying or selling in Huntsville or Madison County? Get a free private page from Zack Yother with the local market, a home value check, plain answers and a direct line to Zack.",
  openGraph: {
    title: "Your own real estate page, free · Zack Yother",
    description: "The Huntsville market, a home value check, plain answers and a direct line to Zack. No app and no password.",
    siteName: "Zack Yother · Capstone Realty",
    type: "website",
  },
  // Only the front door may show up in search results, and only on the live site.
  robots: isStaging() ? { index: false } : { index: true, follow: true },
};

export default async function Home({ searchParams }: { searchParams: Promise<{ app?: string; preview?: string }> }) {
  const { app, preview } = await searchParams;
  // "/?preview=landing": see the front door as a stranger would, even when signed in.
  if (preview === "landing") return <Landing preview />;
  const { user, agent, sb } = await requireAgent();
  if (!user) {
    if (app === "1") redirect("/login");
    return <Landing />;
  }
  if (agent) redirect("/console");
  if (!signupOpen()) redirect("/deal");
  // A login with no client account yet (made its own account, then left before /welcome finished).
  const { data: profile } = await sb.from("profiles").select("id").eq("id", user.id).maybeSingle();
  redirect(profile ? "/deal" : "/welcome");
}
