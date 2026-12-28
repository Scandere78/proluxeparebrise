import "server-only";
import { db } from "@/lib/db";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

/** Qui vend, d'après l'identité remplie dans les réglages. Sans elle, ce que le site connaît déjà. */
export async function readSeller(site: Site): Promise<string[]> {
  const known = [`${SITES[site].legalName}, SIREN ${SITES[site].siren}.`];
  try {
    const row = await db.issuer.findUnique({ where: { site } });
    if (!row) return known;
    return [
      `${row.legalName}, ${row.legalForm}${row.capital ? ` au capital de ${row.capital}` : ""}.`,
      `${row.siret ? `SIRET ${row.siret}` : `SIREN ${row.siren}`}${row.rcs ? `, ${row.rcs}` : ""}${row.vatNumber ? `, TVA ${row.vatNumber}` : ""}.`,
      `Siège : ${row.headOffice}.`,
      ...(row.insurance ? [`Assurance professionnelle : ${row.insurance}.`] : []),
    ];
  } catch (error) {
    console.error("Identité du garage illisible", error);
    return known;
  }
}
