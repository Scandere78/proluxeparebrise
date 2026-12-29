"use client";

import { CalendarDays, FileText, House, Menu, Package, ReceiptText, ScanBarcode, Settings, Truck, Users } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { adminLinks, ON_PHONE_BAR } from "@/lib/admin/nav";
import type { Site } from "@/lib/generated/prisma/enums";

const ICONS = {
  home: House,
  calendar: CalendarDays,
  orders: ReceiptText,
  products: Package,
  storage: ScanBarcode,
  invoices: FileText,
  customers: Users,
  suppliers: Truck,
  settings: Settings,
};

type Props = { garage: Site | null; counts: { orders: number; appointments: number } };

/** Colonne d'icônes sur ordinateur, les mots sortent au survol ; sur téléphone, le quotidien en bas et le reste derrière « Menu ». */
export function AdminNav({ garage, counts }: Props) {
  const path = usePathname();
  // Une demande de rendez-vous fait partie du calendrier.
  const current = path.startsWith("/admin/rendez-vous") ? "/admin/calendrier" : path;
  const isActive = (href: string) => (href === "/admin" ? current === href : current.startsWith(href));
  const links = adminLinks(garage);
  const inMenu = path === "/admin/menu" || links.slice(ON_PHONE_BAR).some(({ href }) => isActive(href));

  return (
    <nav aria-label="Back-office" className="admin-nav">
      {links.map(({ href, label, icon, ...link }, index) => {
        const Icon = ICONS[icon];
        const count = "count" in link ? counts[link.count] : 0;
        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? "page" : undefined}
            className={index < ON_PHONE_BAR ? "" : "desk-only"}
          >
            <span className="rail-tile">
              <Icon aria-hidden strokeWidth={1.8} className="size-[22px]" />
              {count > 0 && <span aria-hidden className="nav-count">{count}</span>}
              <Loading />
            </span>
            <span className="nav-label">
              {label}
              {count > 0 && <span className="sr-only">, {count} à traiter</span>}
            </span>
          </Link>
        );
      })}
      <Link href="/admin/menu" aria-current={inMenu ? "page" : undefined} className="phone-only">
        <span className="rail-tile">
          <Menu aria-hidden strokeWidth={1.8} className="size-[22px]" />
        </span>
        <span className="nav-label">Menu</span>
      </Link>
    </nav>
  );
}

/** Dit que la page arrive, seulement si elle tarde. */
function Loading() {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden className="nav-loading" /> : null;
}
