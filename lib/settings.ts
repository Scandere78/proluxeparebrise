import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import type { Site } from "@/lib/generated/prisma/enums";
import { DEFAULT_SETTINGS } from "@/lib/settings-defaults";
import { hoursSchema, type SettingsData } from "@/lib/validation";

export const SETTINGS_TAG = "reglages";

const readSettings = unstable_cache(
  async (site: Site): Promise<SettingsData> => {
    const row = await db.siteSettings.findUnique({ where: { site } });
    if (!row) return DEFAULT_SETTINGS[site];
    return { ...row, hours: hoursSchema.parse(row.hours) };
  },
  // À changer avec les champs : une ancienne copie en cache n'aurait pas les nouveaux.
  ["reglages-2"],
  { tags: [SETTINGS_TAG], revalidate: 3600 },
);

/** Une base injoignable ne doit pas éteindre la vitrine : on retombe sur les valeurs du code. */
export async function getSettings(site: Site): Promise<SettingsData> {
  try {
    return await readSettings(site);
  } catch (error) {
    console.error("Réglages illisibles, valeurs par défaut utilisées", error);
    return DEFAULT_SETTINGS[site];
  }
}
