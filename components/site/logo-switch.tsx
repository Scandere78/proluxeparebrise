import Image from "next/image";
import type { ReactNode } from "react";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITE_KEYS, SITES } from "@/lib/sites";

const PLACES = ["front", "right", "left"] as const;

/** Les trois logos l'un sur l'autre. Celui qui est choisi passe devant ; aucun choix, ils sont à égalité. */
export function LogoSwitch(props: {
  current: Site | null;
  label: string;
  className: string;
  children: (site: Site, slot: { className: string; image: ReactNode }) => ReactNode;
}) {
  const front = SITE_KEYS.indexOf(props.current ?? "CENTRALE");
  return (
    <div role="group" aria-label={props.label} data-even={props.current ? undefined : ""} className={`logo-switch ${props.className}`}>
      {SITE_KEYS.map((site, index) =>
        props.children(site, {
          className: `logo-slot logo-${PLACES[(index - front + SITE_KEYS.length) % SITE_KEYS.length]}`,
          image: <Image {...SITES[site].logo} alt="" priority sizes="112px" className="size-full object-contain" />,
        }),
      )}
    </div>
  );
}
