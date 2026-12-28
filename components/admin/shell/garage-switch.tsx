"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { chooseGarage } from "@/app/actions/admin-shop";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";
import { SITE_LABEL } from "@/lib/admin/labels";
import { adminLinks, isShopLink } from "@/lib/admin/nav";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

const SHOP_LINKS = adminLinks(null).filter(isShopLink);

/** Un logo filtre tout le back-office sur son garage. Le toucher de nouveau remet les deux. */
export function GarageSwitch({ garage }: { garage: Site | null }) {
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
    <div role="group" aria-label="Garage affiché" data-garage={shown ?? "BOTH"} className="rail-garages">
      {(["PROLUXE", "CENTRALE"] as const).map((site) => (
        <button
          key={site}
          type="button"
          aria-pressed={shown === site}
          data-off={shown !== null && shown !== site ? "" : undefined}
          title={shown === site ? "Afficher les deux garages" : `N'afficher que ${SITES[site].name}`}
          aria-label={`N'afficher que ${SITES[site].name}`}
          onClick={() => choose(site)}
        >
          <span className="rail-tile">
            <Image {...SITES[site].logo} alt="" priority sizes="60px" className="size-full object-contain" />
          </span>
          <span className="nav-label">{SITE_LABEL[site]}</span>
        </button>
      ))}
    </div>
  );
}
