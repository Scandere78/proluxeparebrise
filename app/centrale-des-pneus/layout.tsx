import type { Metadata, Viewport } from "next";
import { SiteShell } from "@/components/site/site-shell";

export const metadata: Metadata = {
  title: { default: "La Centrale des Pneus à Mézières-sur-Seine (78)", template: "%s | La Centrale des Pneus" },
  icons: { icon: "/marques/centrale-des-pneus.png" },
};

export const viewport: Viewport = { themeColor: "#0a5cff" };

export default function CentraleLayout({ children }: { children: React.ReactNode }) {
  return <SiteShell site="CENTRALE">{children}</SiteShell>;
}
