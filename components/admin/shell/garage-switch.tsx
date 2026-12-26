"use client";

import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { chooseGarage } from "@/app/actions/admin-shop";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";
import { LogoPair } from "@/components/site/logo-pair";
import { adminLinks, isShopLink } from "@/lib/admin/nav";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

const SHOP_LINKS = adminLinks(null).filter(isShopLink);

/** Un logo filtre tout le back-office sur son garage. Le toucher de nouveau remet les deux. */
export function GarageSwitch({ garage, className }: { garage: Site | null; className: string }) {
  const [shown, show] = useOptimistic(garage);
  const [, startTransition] = useTransition();
  const announce = useAnnounce();
  const router = useRouter();
  const path = usePathname();

  function choose(site: Site) {
    const next = shown === site ? null : site;
    startTransition(async () => {
      show(next);
      const failed = await attempt(() => chooseGarage(next));
      if (failed) return announce(failed);
      // Proluxe ne vend pas de pièces : ces écrans n'existent plus pour lui.
      if (next === "PROLUXE" && SHOP_LINKS.some(({ href }) => path.startsWith(href))) router.push("/admin");
    });
  }

  return (
    <LogoPair current={shown} label="Garage affiché" className={className}>
      {(site, slot) => (
        <button
          key={site}
          type="button"
          aria-pressed={shown === site}
          title={shown === site ? "Afficher les deux garages" : `N'afficher que ${SITES[site].name}`}
          aria-label={`N'afficher que ${SITES[site].name}`}
          onClick={() => choose(site)}
          className={slot.className}
        >
          {slot.image}
        </button>
      )}
    </LogoPair>
  );
}
