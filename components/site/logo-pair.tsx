import Image from "next/image";
import type { ReactNode } from "react";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

const ORDER = ["PROLUXE", "CENTRALE"] as const;

/** Les deux logos l'un sur l'autre. Celui qui est choisi passe devant ; aucun choix, ils sont à égalité. */
export function LogoPair(props: {
  current: Site | null;
  label: string;
  className: string;
  children: (site: Site, slot: { className: string; image: ReactNode }) => ReactNode;
}) {
  return (
    <div role="group" aria-label={props.label} data-current={props.current ?? "BOTH"} className={`logo-pair ${props.className}`}>
      {ORDER.map((site) =>
        props.children(site, {
          className: `logo-slot logo-${site.toLowerCase()}`,
          image: <Image {...SITES[site].logo} alt="" priority sizes="112px" className="size-full object-contain" />,
        }),
      )}
    </div>
  );
}
