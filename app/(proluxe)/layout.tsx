import { SiteShell } from "@/components/site/site-shell";

export default function ProluxeLayout({ children }: { children: React.ReactNode }) {
  return <SiteShell site="PROLUXE">{children}</SiteShell>;
}
