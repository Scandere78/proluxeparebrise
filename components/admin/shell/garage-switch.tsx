"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { chooseGarage } from "@/app/actions/admin-shop";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";
import { SITE_LABEL } from "@/lib/admin/labels";
import { isAway } from "@/lib/admin/nav";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITE_KEYS, SITES } from "@/lib/sites";

/** Trois garages, trois tableaux de bord : un logo ouvre le sien. */
export function GarageSwitch({ garage }: { garage: Site }) {
  const [shown, show] = useOptimistic(garage);
  const [, startTransition] = useTransition();
  const announce = useAnnounce();
  const router = useRouter();
  const path = usePathname();

  function choose(site: Site) {
    if (site === shown) return;
    startTransition(async () => {
      show(site);
      const failed = await attempt(() => chooseGarage(site));
      if (failed) return announce(failed);
      if (isAway(path, site)) router.push("/admin");
    });
  }

  return (
    <div role="group" aria-label="Garage ouvert" className="rail-garages">
      {SITE_KEYS.map((site) => (
        <button
          key={site}
          type="button"
          aria-pressed={shown === site}
          data-off={shown !== site ? "" : undefined}
          title={SITES[site].name}
          aria-label={SITES[site].name}
          onClick={() => choose(site)}
        >
          <span className="rail-tile">
            <Image {...SITES[site].logo} alt="" priority sizes="104px" className="size-full object-contain" />
          </span>
          <span className="nav-label">{SITE_LABEL[site]}</span>
        </button>
      ))}
    </div>
  );
}
