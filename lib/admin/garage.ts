import "server-only";
import { cookies } from "next/headers";
import { Site } from "@/lib/generated/prisma/enums";

export const GARAGE_COOKIE = "garage";

/** Garage choisi avec les logos : il filtre tout le back-office. Rien de choisi veut dire les deux. */
export async function readGarage(): Promise<Site | undefined> {
  const value = (await cookies()).get(GARAGE_COOKIE)?.value;
  return Object.values(Site).find((site) => site === value);
}
