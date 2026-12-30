import "server-only";
import { compact, isProductBarcode, readCode, spotNumber } from "@/lib/barcode";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { Site } from "@/lib/generated/prisma/enums";
import { literal } from "@/lib/like";
import { SITES } from "@/lib/sites";

const PART = {
  id: true, name: true, brand: true, reference: true, barcode: true, stock: true, priceCents: true, published: true,
  width: true, height: true, diameter: true, loadSpeed: true, season: true,
  category: { select: { name: true, slug: true, site: true } },
  images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
  spot: { select: { id: true, cabinet: true, shelf: true } },
} satisfies Prisma.ProductSelect;

export type Part = Prisma.ProductGetPayload<{ select: typeof PART }>;
export type Spot = { id: string; number: number; cabinet: string; shelf: number };

export type Found =
  | { kind: "spot"; spot: Spot; parts: Part[] }
  | { kind: "part"; part: Part }
  | { kind: "parts"; parts: Part[]; more: boolean }
  | { kind: "unknown"; code: string; isBarcode: boolean }
  | { kind: "nothing"; message: string };

const MAX_RESULTS = 12;
const MAX_ON_SHELF = 200;

export const readPart = (id: string) => db.product.findUnique({ where: { id }, select: PART });

async function openSpot(where: Prisma.StorageSpotWhereUniqueInput): Promise<Found | null> {
  const spot = await db.storageSpot.findUnique({
    where,
    select: { id: true, number: true, cabinet: true, shelf: true, products: { select: PART, orderBy: [{ name: "asc" }, { id: "asc" }], take: MAX_ON_SHELF } },
  });
  if (!spot) return null;
  const { products, ...rest } = spot;
  return { kind: "spot", spot: rest, parts: products };
}

/** « A3 » tapé à la main. */
function openTypedSpot(code: string, site: Site) {
  const typed = /^([A-Z]{1,12})(\d{1,3})$/.exec(compact(code));
  return typed ? openSpot({ site_cabinet_shelf: { site, cabinet: typed[1], shelf: Number(typed[2]) } }) : null;
}

/** La même référence s'écrit avec ou sans espaces selon le fabricant. */
async function readByReference(...codes: string[]) {
  const wanted = [...new Set(codes.map(compact))].filter(Boolean);
  if (!wanted.length) return [];
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Product" WHERE upper(regexp_replace("reference", '[^A-Za-z0-9]', '', 'g')) = ANY(${wanted}) LIMIT ${MAX_RESULTS}`;
  return db.product.findMany({ where: { id: { in: rows.map(({ id }) => id) } }, select: PART });
}

/** Les fiches qui portent cette référence, écrite pareil ou à un espace près. Écrite pareil, elle l'emporte. */
export async function readSameParts(reference: string) {
  const same = await readByReference(reference);
  const exact = same.find((part) => part.reference === reference);
  return exact ? [exact] : same;
}

/** La fiche qui porte déjà cette référence, s'il n'y en a qu'une. */
export async function readSamePart(reference: string) {
  const same = await readSameParts(reference);
  return same.length === 1 ? same[0] : null;
}

/** Un filtre par mot, à réunir dans un `AND`. */
export const matchWords = (typed: string): Prisma.ProductWhereInput[] =>
  typed.split(/\s+/).slice(0, 6).map((word) => {
    const contains = { contains: literal(word), mode: "insensitive" as const };
    return { OR: [{ name: contains }, { brand: contains }, { reference: contains }] };
  });

/** Ce que désigne un code lu ou tapé. `placing` : une pièce attend sa place, « A3 » est donc d'abord une étagère. */
export async function lookUp(raw: string, placing: boolean, site: Site): Promise<Found> {
  const code = readCode(raw);
  if (code.length < 2) return { kind: "nothing", message: "Il faut au moins deux caractères." };

  const label = spotNumber(code);
  if (label !== null) {
    const shelf = await db.storageSpot.findUnique({ where: { number: label }, select: { site: true } });
    if (shelf && shelf.site !== site) return { kind: "nothing", message: `Cette étagère est à ${SITES[shelf.site].name}. Changez de garage pour l'ouvrir.` };
    return (await openSpot({ number: label })) ?? { kind: "nothing", message: "Cette étiquette n'est plus dans vos armoires. Réimprimez-la." };
  }
  if (placing) {
    const spot = await openTypedSpot(code, site);
    if (spot) return spot;
  }
  const byBarcode = await db.product.findUnique({ where: { barcode: code }, select: PART });
  if (byBarcode) return { kind: "part", part: byBarcode };

  // Une référence de douze chiffres ressemble à un code américain, que readCode vient d'allonger.
  const same = await readByReference(code, raw);
  if (same.length === 1) return { kind: "part", part: same[0] };
  if (same.length > 1) return { kind: "parts", parts: same, more: false };

  const spot = await openTypedSpot(code, site);
  if (spot) return spot;

  // Huit chiffres peuvent aussi être un bout de référence : la recherche tranche.
  if (isProductBarcode(code) && code.length > 8) return { kind: "unknown", code, isBarcode: true };

  // Chaque mot compte, dans n'importe quel ordre : « filtre bosch » retrouve « Bosch, filtre à huile ».
  const parts = await db.product.findMany({
    where: {
      category: { site },
      AND: matchWords(code),
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: PART,
    take: MAX_RESULTS + 1,
  });
  if (parts.length) return { kind: "parts", parts: parts.slice(0, MAX_RESULTS), more: parts.length > MAX_RESULTS };
  return { kind: "unknown", code, isBarcode: isProductBarcode(code) };
}

export type Cabinet = { name: string; shelves: { id: string; number: number; shelf: number; parts: number; photo: string | null }[] };

/** Les armoires d'un garage dans l'ordre, chacune avec ses étagères de haut en bas. `photo` est l'identifiant de l'image. */
export async function readCabinets(site: Site): Promise<Cabinet[]> {
  const spots = await db.storageSpot.findMany({
    where: { site },
    orderBy: [{ cabinet: "asc" }, { shelf: "asc" }],
    select: { id: true, number: true, cabinet: true, shelf: true, photo: { select: { id: true } }, _count: { select: { products: true } } },
  });
  const cabinets = new Map<string, Cabinet>();
  for (const { cabinet, photo, _count, ...shelf } of spots) {
    if (!cabinets.has(cabinet)) cabinets.set(cabinet, { name: cabinet, shelves: [] });
    cabinets.get(cabinet)!.shelves.push({ ...shelf, parts: _count.products, photo: photo?.id ?? null });
  }
  return [...cabinets.values()];
}

/** Les pneus et les jantes ont leur rack : seules les pièces attendent une étagère. */
export const PART_TO_STORE = { spotId: null, stock: { gt: 0 }, width: null, diameter: null } satisfies Prisma.ProductWhereInput;

const QUEUE_SHOWN = 5;

/** Les dernières arrivées d'abord : ce sont elles qui traînent encore sur le comptoir. */
export async function readQueue(site: Site) {
  const where = { ...PART_TO_STORE, category: { site } };
  const [parts, total] = await Promise.all([
    db.product.findMany({ where, select: PART, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: QUEUE_SHOWN }),
    db.product.count({ where }),
  ]);
  return { parts, total };
}
