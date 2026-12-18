import type { Metadata } from "next";
import "./globals.css";
import { isStaging } from "@/lib/staging";

export const metadata: Metadata = { title: "Zack Yother · Capstone Realty", robots: { index: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {isStaging() && <div className="staging-bar">Test copy · sample data · only you can see this</div>}
        {children}
      </body>
    </html>
  );
}
