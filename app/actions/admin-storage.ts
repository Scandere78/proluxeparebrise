"use server";

import { revalidateTag } from "next/cache";
import { z } from "zod";
import type { AdminResult } from "@/app/actions/admin";
import { readGarage } from "@/lib/admin/garage";
import { refresh } from "@/lib/admin/refresh";
import { requireAdmin } from "@/lib/auth";
import { isProductBarcode, spotCode } from "@/lib/barcode";
import { CATALOG_TAG } from "@/lib/catalog";
import { db } from "@/lib/db";
import { isUniqueError } from "@/lib/duplicate";
import { freeSlug } from "@/lib/product-slug";
import { SITES, type Shop } from "@/lib/sites";
import { shopSchema } from "@/lib/validation";
import { correctStock } from "@/lib/stock";
import { lookUp, readPart, type Found, type Part } from "@/lib/storage";
import { fieldErrors, productSchema } from "@/lib/validation";

type PartResult = AdminResult & { part?: Part };

const idSchema = z.string().min(1).max(40);
const failure = (message: string): AdminResult => ({ ok: false, message });
const GONE = "Cette pièce n'est plus dans les produits.";

/** La pièce telle qu'elle est après l'action, pour que l'écran montre la vérité et non ce qu'il espérait. */
async function done(id: string, message: string): Promise<PartResult> {
  refresh();
  const part = await readPart(id);
  return part ? { ok: true, message, part } : failure(GONE);
}

export async function scan(raw: string, placing: boolean): Promise<Found> {
  await requireAdmin();
  return lookUp(z.string().max(200).parse(raw), z.boolean().parse(placing), await readGarage());
}

/** Une pièce touchée dans une liste : la liste date peut-être de dix minutes, on relit sa place. */
export async function openPart(partId: string): Promise<PartResult> {
  await requireAdmin();
  const part = await readPart(idSchema.parse(partId));
  return part ? { ok: true, message: "", part } : failure(GONE);
}

/** Range une pièce, ou la sort des armoires. `seen` est la place que montrait l'écran. */
export async function placePart(partId: string, spotId: string | null, seen: string | null): Promise<PartResult> {
  await requireAdmin();
  const id = idSchema.parse(partId);
  const target = spotId === null ? null : await db.storageSpot.findUnique({ where: { id: idSchema.parse(spotId) } });
  if (spotId !== null && !target) return failure("Cette étagère n'existe plus.");
  if (target && (await db.product.count({ where: { id, category: { site: { not: target.site } } } }))) return failure(`Cette étagère est à ${SITES[target.site].name}.`);
  const { count } = await db.product.updateMany({ where: { id, spotId: idSchema.nullable().parse(seen) }, data: { spotId: target?.id ?? null } });
  const result = await done(id, target ? `Rangée en ${spotCode(target)}` : "Retirée des armoires");
  // Déjà au bon endroit : la réponse d'avant s'est perdue en route, le geste est bien fait.
  if (count || !result.part || result.part.spot?.id === target?.id) return result;
  return { ...result, ok: false, message: "Quelqu'un vient de la déplacer. Voici sa place." };
}

/** Une pièce prise ou rendue. `seen` est le stock affiché : recommencer après une coupure ne la compte pas deux fois. */
export async function moveOne(partId: string, step: 1 | -1, seen: number): Promise<PartResult> {
  await requireAdmin();
  const id = idSchema.parse(partId);
  const by = z.union([z.literal(1), z.literal(-1)]).parse(step);
  const before = z.number().int().min(by === 1 ? 0 : 1).max(by === 1 ? 9998 : 9999).parse(seen);
  const isMoved = await correctStock(db, id, before, before + by);
  const result = await done(id, by === 1 ? "Une de plus" : "Une de moins");
  if (isMoved) revalidateTag(CATALOG_TAG);
  else if (result.part) return { ...result, ok: false, message: "Le stock venait de changer. Vérifiez le nombre affiché." };
  return result;
}

/** Retient le code-barres d'une pièce déjà connue par sa référence. */
export async function linkBarcode(partId: string, barcode: string): Promise<PartResult> {
  await requireAdmin();
  const id = idSchema.parse(partId);
  if (!isProductBarcode(barcode)) return failure("Ce code-barres est illisible, scannez-le de nouveau.");
  try {
    const { count } = await db.product.updateMany({ where: { id, barcode: null }, data: { barcode } });
    if (!count) return failure("Cette pièce a déjà un autre code-barres. Changez-le sur sa fiche.");
  } catch (error) {
    if (isUniqueError(error)) return failure("Ce code-barres est déjà celui d'une autre pièce.");
    throw error;
  }
  return done(id, "Code-barres retenu");
}

const { name, brand, reference, barcode, priceCents, stock, categoryId } = productSchema.shape;
const newPartSchema = z.object({ name, brand, reference, barcode, priceCents, stock, categoryId });

/** Une pièce sortie du carton : juste de quoi la ranger. Elle reste hors boutique jusqu'à ce qu'on la mette en vente. */
export async function addPart(form: FormData): Promise<PartResult> {
  await requireAdmin();
  const parsed = newPartSchema.safeParse(
    Object.fromEntries(Object.keys(newPartSchema.shape).map((key) => [key, String(form.get(key) ?? "")])),
  );
  if (!parsed.success) return { ok: false, message: "Vérifiez les champs signalés.", errors: fieldErrors(parsed.error) };
  const { data } = parsed;
  // Sans l'un des deux, rien ne permettrait de la retrouver, ni de voir qu'elle est déjà là.
  if (!data.reference && !data.barcode) {
    return { ok: false, message: "Vérifiez les champs signalés.", errors: { reference: "Il faut une référence ou un code-barres" } };
  }
  if (!(await db.category.count({ where: { id: data.categoryId } }))) {
    return { ok: false, message: "Vérifiez les champs signalés.", errors: { categoryId: "Choisissez un rayon" } };
  }
  try {
    const slug = await freeSlug([data.brand, data.name, data.reference].filter(Boolean).join(" "));
    const { id } = await db.product.create({ data: { ...data, slug, published: false }, select: { id: true } });
    return await done(id, "Pièce ajoutée");
  } catch (error) {
    if (!isUniqueError(error)) throw error;
    const taken = data.reference && (await db.product.count({ where: { reference: data.reference } }));
    return taken
      ? { ok: false, message: "Cette référence existe déjà.", errors: { reference: "Déjà utilisée" } }
      : failure("Une pièce identique vient d'être ajoutée. Scannez-la de nouveau.");
  }
}

const cabinetSchema = z.object({
  cabinet: z.string().trim().toUpperCase().regex(/^[A-Z]{1,12}$/, "Des lettres seulement, sans accent : A, B ou FILTRES"),
  shelves: z.coerce.number("Entre 1 et 40").int("Entre 1 et 40").min(1, "Entre 1 et 40").max(40, "Entre 1 et 40"),
});

/** Crée les étagères qui manquent : redonner la même armoire avec un nombre plus grand l'agrandit. */
export async function addCabinet(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const parsed = cabinetSchema.safeParse({ cabinet: form.get("cabinet") ?? "", shelves: form.get("shelves") ?? "" });
  if (!parsed.success) return { ok: false, message: "Vérifiez les champs signalés.", errors: fieldErrors(parsed.error) };
  const { cabinet, shelves } = parsed.data;
  const site = shopSchema.parse(form.get("site"));
  const { count } = await db.storageSpot.createMany({
    data: Array.from({ length: shelves }, (_, index) => ({ site, cabinet, shelf: index + 1 })),
    skipDuplicates: true,
  });
  refresh();
  if (!count) return failure(`L'armoire ${cabinet} a déjà ces étagères.`);
  return { ok: true, message: `Armoire ${cabinet} : ${count} ${count > 1 ? "étagères ajoutées" : "étagère ajoutée"}` };
}

export async function deleteCabinet(site: Shop, cabinet: string): Promise<AdminResult> {
  await requireAdmin();
  await db.storageSpot.deleteMany({ where: { site: shopSchema.parse(site), cabinet: z.string().max(12).parse(cabinet) } });
  refresh();
  return { ok: true, message: `Armoire ${cabinet} retirée` };
}
