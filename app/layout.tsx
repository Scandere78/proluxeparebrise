import type { Metadata, Viewport } from "next";
import { Manrope, Saira_Condensed } from "next/font/google";
import { ScreenWaker } from "@/components/screen-waker";
import { SITE_URL } from "@/lib/site-url";
import "@/styles/globals.css";

const text = Manrope({ subsets: ["latin"], variable: "--font-text" });
const display = Saira_Condensed({ subsets: ["latin"], weight: "900", variable: "--font-display" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Proluxe Pare-Brise à Mézières-sur-Seine (78)", template: "%s" },
  icons: { icon: "/favicon.svg" },
  openGraph: { locale: "fr_FR", type: "website" },
};

export const viewport: Viewport = { themeColor: "#e4121c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${text.variable} ${display.variable}`}>
      <body>
        {children}
        <ScreenWaker />
      </body>
    </html>
  );
}
