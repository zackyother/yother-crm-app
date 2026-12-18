import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Zack Yother · Capstone Realty", robots: { index: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
