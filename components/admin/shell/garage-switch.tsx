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

/** Un logo filtre tout le back-office sur son site. Le toucher de nouveau les remet tous. */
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
      if (next && isAway(path, next)) router.push("/admin");
    });
  }

  return (
    <div role="group" aria-label="Site affiché" className="rail-garages">
      {SITE_KEYS.map((site) => (
        <button
          key={site}
          type="button"
          aria-pressed={shown === site}
          data-off={shown !== null && shown !== site ? "" : undefined}
          title={shown === site ? "Tout afficher" : `N'afficher que ${SITES[site].name}`}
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
