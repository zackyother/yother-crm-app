import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import "./homes/search.css";
import "./homes/snap/snap.css";
import "./answers/answers.css";
import "./deal/hub.css";
import "./deal/near.css";
import "./deal/no-deal.css";
import "./deal/stage-cards.css";
import "./deal/questionnaire/questionnaire.css";
import "./deal/listing-copy.css";
import "./deal/price/price.css";
import "./console/activity/activity.css";
import { isStaging } from "@/lib/staging";

const inter = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const grotesk = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "https://yother-crm-app.vercel.app"),
  title: "Zack Yother · Capstone Realty",
  description: "Your private page from Zack Yother: every step, date and update on your home sale or purchase.",
  applicationName: "Zack Yother",
  appleWebApp: { title: "Zack Yother", capable: true, statusBarStyle: "default" },
  openGraph: { title: "Zack Yother · Capstone Realty", description: "Your home, step by step. Every step, date and update in one place.", siteName: "Zack Yother · Capstone Realty", type: "website" },
  robots: { index: false },
};
export const viewport: Viewport = { themeColor: "#16324F", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${grotesk.variable}`}>
      <body>
        {isStaging() && <div className="staging-bar">Test copy · sample data · only you can see this</div>}
        {children}
      </body>
    </html>
  );
}
