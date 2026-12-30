import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Site } from "@/lib/generated/prisma/enums";
import type { Shop } from "@/lib/sites";

export const GARAGE_COOKIE = "garage";

/** Le garage ouvert avec les logos. Chacun a son tableau de bord, on est donc toujours dans l'un des trois. */
export async function readGarage(): Promise<Site> {
  const value = (await cookies()).get(GARAGE_COOKIE)?.value;
  return Object.values(Site).find((site) => site === value) ?? "PROLUXE";
}

/** Le garage ouvert, sur une page d'armoires. Le pare-brise n'en a pas : retour à son accueil. */
export async function readShop(): Promise<Shop> {
  const garage = await readGarage();
  if (garage === "PROLUXE") redirect("/admin");
  return garage;
}
