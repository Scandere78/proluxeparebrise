import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Manrope, Saira_Condensed } from "next/font/google";
import { SITE_URL } from "@/lib/site-url";
import "@/styles/globals.css";

const text = Manrope({ subsets: ["latin"], variable: "--font-text" });
const display = Saira_Condensed({ subsets: ["latin"], weight: "900", variable: "--font-display" });
// Le back-office garde une police de logiciel, plus discrète.
const admin = Instrument_Sans({ subsets: ["latin"], variable: "--font-admin", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Proluxe Pare-Brise à Épône (78)", template: "%s" },
  icons: { icon: "/favicon.svg" },
  openGraph: { locale: "fr_FR", type: "website" },
};

export const viewport: Viewport = { themeColor: "#e4121c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${text.variable} ${display.variable} ${admin.variable}`}>
      <body>{children}</body>
    </html>
  );
}
