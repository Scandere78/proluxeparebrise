import { PartsDesk } from "@/components/admin/home/parts-desk";
import { ProluxeDesk } from "@/components/admin/home/proluxe-desk";
import { TyresDesk } from "@/components/admin/home/tyres-desk";
import type { Counts } from "@/lib/admin/os-counts";
import type { Site } from "@/lib/generated/prisma/enums";

/** L'accueil de l'ordinateur. Trois métiers, trois tableaux : l'agenda au pare-brise, les tailles aux pneus, les armoires aux pièces. */
export function DeskHome({ garage, counts }: { garage: Site; counts: Counts }) {
  if (garage === "PROLUXE") return <ProluxeDesk />;
  return garage === "CENTRALE" ? <TyresDesk counts={counts} /> : <PartsDesk />;
}
