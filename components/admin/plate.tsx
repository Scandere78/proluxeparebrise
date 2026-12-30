import Image from "next/image";
import { SITE_LABEL } from "@/lib/admin/labels";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

/** La plaque, telle qu'on la lit sur la voiture : c'est elle qu'on cherche des yeux à l'atelier. */
export function Plate({ value, className = "" }: { value: string; className?: string }) {
  if (!value) return null;
  return (
    <span className={`plate ${className}`}>
      <span aria-hidden className="plate-band">
        F
      </span>
      <span className="plate-number">{value}</span>
      <span aria-hidden className="plate-band" />
    </span>
  );
}

/** Le garage se reconnaît à son logo, jamais à une couleur à apprendre. */
export function GarageLogo({ site }: { site: Site }) {
  return <Image {...SITES[site].logo} alt={SITE_LABEL[site]} title={SITES[site].name} sizes="24px" className="size-6 shrink-0 object-contain" />;
}
