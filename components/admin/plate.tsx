import type { Site } from "@/lib/generated/prisma/enums";
import { SITE_LABEL } from "@/lib/admin/labels";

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

export function GarageDot({ site }: { site: Site }) {
  return (
    <span className={`size-2.5 shrink-0 rounded-full ${site === "PROLUXE" ? "bg-proluxe" : "bg-centrale"}`}>
      <span className="sr-only">{SITE_LABEL[site]}</span>
    </span>
  );
}
