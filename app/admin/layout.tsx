import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { AssistantProvider } from "@/components/admin/assistant";
import { NoticeProvider } from "@/components/admin/notice";
import { Clock } from "@/components/admin/os/clock";
import { Glyph } from "@/components/admin/os/glyph";
import { CommandPalette } from "@/components/admin/shell/command-palette";
import { GarageSwitch } from "@/components/admin/shell/garage-switch";
import { readGarage } from "@/lib/admin/garage";
import { ORDER_TO_REFUND } from "@/lib/admin/list";
import { isAiReady } from "@/lib/ai";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Back-office", robots: { index: false, follow: false }, manifest: "/admin.webmanifest", appleWebApp: { capable: true, title: "Garage", statusBarStyle: "black" }, icons: { icon: "/favicon.svg", apple: "/marques/appli-192.png" } };
export const viewport: Viewport = { themeColor: "#181a1e", viewportFit: "cover" };

export default async function AdminLayout({ children, panneau }: { children: React.ReactNode; panneau: React.ReactNode }) {
  await requireAdmin();
  const garage = await readGarage();
  const [orders, appointments] = await Promise.all([
    db.order.count({ where: { OR: [{ status: "NOUVELLE" }, ORDER_TO_REFUND] } }),
    db.appointment.count({ where: { status: "NOUVEAU", site: garage } }),
  ]);
  const screen = (
    <>
      <main className="admin-main">{children}</main>
      {panneau}
    </>
  );
  return (
    <div data-site="ADMIN" data-garage={garage} className="admin-shell">
      <NoticeProvider>
        <div className="admin-rail">
          <GarageSwitch garage={garage} />
          <div className="rail-panel">
            <CommandPalette garage={garage} />
            <Clock />
            <AdminNav garage={garage} counts={{ orders, appointments }} />
          </div>
          <Link href="/admin/reglages" aria-label="Réglages" className="rail-settings">
            <Glyph name="settings" className="size-6" />
          </Link>
        </div>
        {isAiReady() ? <AssistantProvider>{screen}</AssistantProvider> : screen}
      </NoticeProvider>
    </div>
  );
}
