import type { Metadata, Viewport } from "next";
import { SiteShell } from "@/components/site/site-shell";

export const metadata: Metadata = {
  title: { default: "La Centrale des Pièces à Mézières-sur-Seine (78)", template: "%s | La Centrale des Pièces" },
  icons: { icon: "/marques/centrale-des-pieces.png" },
};

export const viewport: Viewport = { themeColor: "#0070c4" };

export default function PiecesLayout({ children }: { children: React.ReactNode }) {
  return <SiteShell site="PIECES">{children}</SiteShell>;
}
