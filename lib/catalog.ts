import "server-only";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { compact } from "@/lib/barcode";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import { literal } from "@/lib/like";
import type { Shop } from "@/lib/sites";

export const CATALOG_TAG = "catalogue";
export const PAGE_SIZE = 24;

const cardSelect = {
  id: true,
  slug: true,
  name: true,
  brand: true,
  condition: true,
  priceCents: true,
  beforeCents: true,
  stock: true,
  width: true,
  height: true,
  diameter: true,
  loadSpeed: true,
  season: true,
  labelFuel: true,
  labelWet: true,
  labelNoise: true,
  labelNoiseDb: true,
  labelSnow: true,
  eprelId: true,
  category: { select: { name: true, slug: true, site: true } },
  images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
} satisfies Prisma.ProductSelect;

export type ProductCard = Prisma.ProductGetPayload<{ select: typeof cardSelect }>;

const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max).optional().catch(undefined);

/** Toute valeur d'URL inattendue est ignorée au lieu de faire tomber la page. */
export const filtersSchema = z.object({
  rayon: z.string().regex(/^[a-z0-9-]{1,80}$/).optional().catch(undefined),
  q: z.string().trim().max(60).transform((v) => v.toLowerCase() || undefined).optional().catch(undefined),
  largeur: int(100, 400),
  hauteur: int(20, 95),
  diametre: int(10, 24),
  saison: z.enum(["ETE", "HIVER", "QUATRE_SAISONS"]).optional().catch(undefined),
  etat: z.enum(["NEUF", "OCCASION"]).optional().catch(undefined),
  tri: z.enum(["prix", "prix-desc"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(500).catch(1).default(1),
});
export type Filters = z.infer<typeof filtersSchema>;

const words = (q: string) => q.split(/\s+/).filter(Boolean).slice(0, 5);

export const searchProducts = unstable_cache(
  async (site: Shop, f: Filters) => {
    // « W962 » doit trouver « W 962/15 » : une référence se compare sans ses espaces ni ses barres.
    const code = compact(f.q ?? "");
    const sameCode =
      code.length > 2 && /\d/.test(code)
        ? await db.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "Product" WHERE "published" AND upper(regexp_replace("reference", '[^A-Za-z0-9]', '', 'g')) LIKE ${`%${code}%`} LIMIT 200`
        : [];
    const where: Prisma.ProductWhereInput = {
      published: true,
      category: { site, slug: f.rayon },
      width: f.largeur,
      height: f.hauteur,
      diameter: f.diametre,
      season: f.saison,
      condition: f.etat,
      OR: f.q
        ? [
            { id: { in: sameCode.map(({ id }) => id) } },
            {
              AND: words(f.q).map((word) => ({
                OR: [
                  { name: { contains: literal(word), mode: "insensitive" as const } },
                  { brand: { contains: literal(word), mode: "insensitive" as const } },
                  { reference: { contains: literal(word), mode: "insensitive" as const } },
                ],
              })),
            },
          ]
        : undefined,
    };
    const orderBy: Prisma.ProductOrderByWithRelationInput[] = [
      ...(f.tri ? [{ priceCents: f.tri === "prix" ? ("asc" as const) : ("desc" as const) }] : []),
      { createdAt: "desc" },
      { id: "asc" },
    ];
    const [products, total] = await Promise.all([
      db.product.findMany({ where, orderBy, select: cardSelect, skip: (f.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      db.product.count({ where }),
    ]);
    return { products, total };
  },
  ["recherche"],
  { tags: [CATALOG_TAG], revalidate: 3600 },
);

export const getCategories = unstable_cache(
  (site: Shop) =>
    db.category.findMany({
      where: { site, products: { some: { published: true } } },
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { name: true, slug: true },
    }),
  ["rayons"],
  { tags: [CATALOG_TAG], revalidate: 3600 },
);

/** Uniquement les tailles réellement en ligne, pour que le sélecteur mène toujours à un résultat. */
export const getTyreSizes = unstable_cache(
  async () => {
    const rows = await db.product.findMany({
      where: { published: true, category: { site: "CENTRALE" }, width: { not: null }, height: { not: null }, diameter: { not: null } },
      distinct: ["width", "height", "diameter"],
      select: { width: true, height: true, diameter: true },
      orderBy: [{ width: "asc" }, { height: "asc" }, { diameter: "asc" }],
    });
    return rows as { width: number; height: number; diameter: number }[];
  },
  ["tailles"],
  { tags: [CATALOG_TAG], revalidate: 3600 },
);

export const getProduct = unstable_cache(
  (site: Shop, slug: string) =>
    db.product.findFirst({
      where: { slug, published: true, category: { site } },
      select: {
        ...cardSelect,
        reference: true,
        description: true,
        images: { select: { id: true }, orderBy: { position: "asc" } },
      },
    }),
  ["produit"],
  { tags: [CATALOG_TAG], revalidate: 3600 },
);

/** L'accueil reste debout si la base ne répond pas : la section catalogue s'efface. */
export async function getHomeCatalog(site: Shop) {
  try {
    const [{ products }, sizes, categories] = await Promise.all([
      searchProducts(site, filtersSchema.parse({})),
      site === "CENTRALE" ? getTyreSizes() : [],
      getCategories(site),
    ]);
    return { products: products.slice(0, 8), sizes, categories };
  } catch (error) {
    console.error("Catalogue illisible sur l'accueil", error);
    return { products: [], sizes: [], categories: [] };
  }
}
