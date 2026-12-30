"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { AppIcon, Glyph } from "@/components/admin/os/glyph";
import { adminLinks, appOf, ON_PHONE_BAR } from "@/lib/admin/nav";
import type { Site } from "@/lib/generated/prisma/enums";

type Props = { garage: Site | null; counts: { orders: number; appointments: number } };

/** Colonne d'applis sur ordinateur et tablette ; sur téléphone, le quotidien en bas et le reste sur l'accueil. */
export function AdminNav({ garage, counts }: Props) {
  const current = appOf(usePathname()).href;
  return (
    <nav aria-label="Back-office" className="admin-nav">
      {adminLinks(garage).map(({ href, label, icon, ...link }, index) => {
        const count = "count" in link ? counts[link.count] : 0;
        return (
          <Link key={href} href={href} aria-current={href === current ? "page" : undefined} className={index < ON_PHONE_BAR ? "" : "desk-only"}>
            <span className="rail-tile">
              <Glyph name={icon} className="size-[22px] md:hidden" />
              <AppIcon name={icon} className="size-7 max-md:hidden" />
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
    </nav>
  );
}

/** Dit que la page arrive, seulement si elle tarde. */
function Loading() {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden className="nav-loading" /> : null;
}
