import "server-only";
import { isProductBarcode, readCode, spotNumber } from "@/lib/barcode";
import { db } from "@/lib/db";
import { isUniqueError, retryOnDuplicate } from "@/lib/duplicate";
import { slugify } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { Site } from "@/lib/generated/prisma/enums";
import { toParisInput } from "@/lib/paris-time";
import { freeSlug } from "@/lib/product-slug";
import { SITES } from "@/lib/sites";
import { readPart, readSamePart, readSameParts, type Part } from "@/lib/storage";
import { TO_SORT, TYRES_TO_SORT, UNNAMED } from "@/lib/unnamed";

/** `counted` : les boîtes scannées aujourd'hui, tous téléphones réunis. */
export type Counted = { kind: "here"; part: Part; counted: number } | { kind: "elsewhere"; part: Part } | { kind: "refused"; message: string };
/** `photo` : `quantity` est ce qu'on voit sur l'étagère, déjà compté ou non. `day` : le jour du scan. Un paquet resté sans réseau ne commence pas un nouveau compte le lendemain. */
export type Batch = { id: string; quantity: number; day: string; photo?: boolean };

const refused = (message: string): Counted => ({ kind: "refused", message });
const today = () => toParisInput(new Date()).slice(0, 10);

/**
 * Ce que de nouvelles boîtes ajoutent au stock. Les premières confirment le stock déjà connu au début du comptage,
 * les suivantes sont en plus : scanner ne fait donc jamais baisser un stock.
 */
const extra = (base: number, counted: number, boxes: number) => Math.max(0, counted + boxes - Math.max(base, counted));

type CountState = { stock: number; countedOn: string; counted: number; countBase: number };
function addBoxes(part: CountState, boxes: number, day: string) {
  const isRunning = part.countedOn === day;
  const counted = isRunning ? part.counted : 0;
  const countBase = isRunning ? part.countBase : part.stock;
  return { countedOn: day, countBase, counted: counted + boxes, stock: part.stock + extra(countBase, counted, boxes) };
}

/** Les boîtes scannées sur une étagère, par paquets numérotés. */
export async function countOnShelf(spotId: string, raw: string, batch: Batch): Promise<Counted> {
  const code = readCode(raw).slice(0, 60);
  const isBarcode = isProductBarcode(code);
  if (code.length < 3 || spotNumber(code) !== null) return refused("Ce code n'est pas celui d'une pièce.");
  const shelf = await db.storageSpot.findUnique({ where: { id: spotId }, select: { site: true } });
  if (!shelf) return refused("Cette étagère n'existe plus.");

  const byBarcode = await db.product.findUnique({ where: { barcode: code }, select: { id: true, category: { select: { site: true } } } });
  let known: { id: string; category?: { site: Site } } | null = byBarcode;
  if (!known) {
    const same = await readSameParts(code);
    if (same.length > 1) return refused("Plusieurs fiches portent cette référence. Ouvrez Produits pour n'en garder qu'une.");
    known = same[0] ?? null;
  }
  if (known?.category && known.category.site !== shelf.site) return refused(`Cet article est à ${SITES[known.category.site].name}. Changez de garage pour le compter.`);
  if (!known) {
    const rayon = shelf.site === "CENTRALE" ? { ...TYRES_TO_SORT, site: shelf.site } : { ...TO_SORT, site: "PIECES" as const };
    const { id: categoryId } = await db.category.upsert({ where: { slug: rayon.slug }, update: {}, create: { ...rayon, position: 999 } });
    // Un second téléphone peut créer la même au même instant : on relit alors la sienne.
    known = await retryOnDuplicate(
      async () =>
        (await db.product.findFirst({ where: { OR: [{ barcode: code }, { reference: code }] }, select: { id: true } })) ??
        (await db.product.create({
          data: { name: UNNAMED, slug: await freeSlug(`piece ${code}`), ...(isBarcode ? { barcode: code } : { reference: code }), priceCents: 0, published: false, categoryId, spotId },
          select: { id: true },
        })),
    );
  }
  return count(known.id, spotId, batch);
}

async function count(id: string, spotId: string, { id: batchId, quantity, day, photo }: Batch): Promise<Counted> {
  const state = await db.$transaction(async (tx) => {
    // Deux téléphones sur la même pièce passent l'un après l'autre.
    await tx.$queryRaw`SELECT 1 FROM "Product" WHERE "id" = ${id} FOR UPDATE`;
    const part = await tx.product.findUnique({ where: { id }, select: { stock: true, countedOn: true, counted: true, countBase: true, spotId: true } });
    if (!part) return null;
    if (part.spotId !== null && part.spotId !== spotId) return "elsewhere";
    const { count: isNew } = await tx.scanBatch.createMany({ data: { id: batchId }, skipDuplicates: true });
    if (!isNew) return part.counted;
    const scanned = day > today() ? today() : day;
    const countedOn = scanned > part.countedOn ? scanned : part.countedOn;
    // Deux téléphones qui photographient la même étagère voient les mêmes boîtes.
    const boxes = photo && countedOn === part.countedOn ? Math.max(0, quantity - part.counted) : quantity;
    const data = addBoxes(part, boxes, countedOn);
    await tx.product.update({ where: { id }, data: { ...data, spotId } });
    return data.counted;
  });
  const part = await readPart(id);
  if (state === null || !part) return refused("Cette pièce vient d'être supprimée.");
  return state === "elsewhere" ? { kind: "elsewhere", part } : { kind: "here", part, counted: state };
}

/** « Filtre à huile » va dans « Filtres » quand ce rayon existe. Sinon la pièce attend dans « À classer ». */
export function guessCategory<T extends { slug: string }>(name: string, categories: T[]) {
  const words = slugify(name).split("-").map((word) => word.replace(/[sx]$/, ""));
  return categories
    .filter(({ slug }) => slug !== TO_SORT.slug && slug !== TYRES_TO_SORT.slug)
    .find(({ slug }) => {
      const wanted = slug.split("-").filter((word) => word.length > 3).map((word) => word.replace(/[sx]$/, ""));
      return wanted.length > 0 && wanted.every((word) => words.includes(word));
    });
}

/** Donne son nom à une boîte scannée. Une pièce déjà nommée à la main n'est jamais renommée. */
export async function nameCounted(id: string, { name, brand, reference }: { name: string; brand: string; reference: string }) {
  const box = await db.product.findUnique({ where: { id }, select: { category: { select: { site: true } } } });
  const categories = await db.category.findMany({ where: { site: box?.category.site ?? "PIECES" }, select: { id: true, slug: true } });
  const same = reference ? await readSamePart(reference) : null;
  // La même référence dans l'autre boutique est un autre stock : on n'y touche pas.
  const twin = same && same.id !== id && same.category.site === box?.category.site ? same : null;
  const where = { id, name: UNNAMED };
  const data = { name, brand, categoryId: guessCategory(name, categories)?.id };
  try {
    await db.product.updateMany({ where, data: { ...data, ...(reference && !twin && { reference }) } });
  } catch (error) {
    // Plusieurs fiches portent cette référence : la boîte prend son nom, le tri se fait à la main.
    if (!isUniqueError(error)) throw error;
    await db.product.updateMany({ where, data });
  }
  return { part: await readPart(id), twin };
}

const COUNT_STATE = { stock: true, spotId: true, countedOn: true, counted: true, countBase: true } as const;

/**
 * La boîte scannée est une pièce déjà en fiche : la fiche prend son code, sa place, ses photos et son compte.
 * Rend le nouveau stock, ou null quand les deux fiches doivent rester séparées.
 */
export async function joinCounted(tx: Prisma.TransactionClient, id: string, twinId: string) {
  await tx.$queryRaw`SELECT 1 FROM "Product" WHERE "id" IN (${id}, ${twinId}) ORDER BY "id" FOR UPDATE`;
  const box = await tx.product.findUnique({ where: { id }, select: { ...COUNT_STATE, barcode: true, published: true, category: { select: { site: true } }, _count: { select: { orderItems: true, supplierItems: true } } } });
  const twin = await tx.product.findUnique({ where: { id: twinId }, select: { ...COUNT_STATE, barcode: true, category: { select: { site: true } } } });
  if (!box?.barcode || !twin || twin.barcode || box.category.site !== twin.category.site || box.published || box._count.orderItems || box._count.supplierItems) return null;
  // Sur deux étagères, ce sont forcément d'autres boîtes. Sinon elles confirment d'abord le stock connu.
  const isApart = twin.spotId !== null && box.spotId !== null && twin.spotId !== box.spotId;
  const data = isApart ? { stock: twin.stock + box.stock, countedOn: today(), counted: box.stock, countBase: 0 } : addBoxes(twin, box.stock, today());
  await tx.productImage.updateMany({ where: { productId: id }, data: { productId: twinId } });
  await tx.product.delete({ where: { id } });
  await tx.product.update({ where: { id: twinId }, data: { ...data, barcode: box.barcode, spotId: box.spotId ?? twin.spotId } });
  return data.stock;
}
