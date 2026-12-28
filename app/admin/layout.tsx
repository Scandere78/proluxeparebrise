import type { Metadata, Viewport } from "next";
import { AdminNav } from "@/components/admin/admin-nav";
import { NoticeProvider } from "@/components/admin/notice";
import { CommandPalette } from "@/components/admin/shell/command-palette";
import { GarageSwitch } from "@/components/admin/shell/garage-switch";
import { readGarage } from "@/lib/admin/garage";
import { ORDER_TO_REFUND } from "@/lib/admin/list";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Back-office", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#3a4150" };

export default async function AdminLayout({ children, panneau }: { children: React.ReactNode; panneau: React.ReactNode }) {
  await requireAdmin();
  const garage = (await readGarage()) ?? null;
  const [orders, appointments] = await Promise.all([
    db.order.count({ where: { OR: [{ status: "NOUVELLE" }, ORDER_TO_REFUND] } }),
    db.appointment.count({ where: { status: "NOUVEAU", site: garage ?? undefined } }),
  ]);
  return (
    <div data-site="ADMIN" className="admin-shell">
      <NoticeProvider>
        <div className="admin-rail">
          <GarageSwitch garage={garage} />
          <CommandPalette />
          <AdminNav garage={garage} counts={{ orders, appointments }} />
        </div>
        <main className="admin-main">{children}</main>
        {panneau}
      </NoticeProvider>
    </div>
  );
}
