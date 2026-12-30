import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { PARTS_PATH, productPath, SHOP_PATH, TERMS_PATH } from "@/lib/sites";
import { SITE_URL } from "@/lib/site-url";

export const revalidate = 3600;

const PAGES = ["/", "/vitrages", "/assurance", "/rendez-vous", "/centrale-des-pneus", SHOP_PATH,
  "/centrale-des-pneus/atelier", "/centrale-des-pneus/rendez-vous", TERMS_PATH,
  "/centrale-des-pieces", PARTS_PATH, "/centrale-des-pieces/demande"];

async function readProducts() {
  try {
    return await db.product.findMany({ where: { published: true }, select: { slug: true, updatedAt: true, category: { select: { site: true } } }, take: 40_000 });
  } catch (error) {
    console.error("Plan du site sans les produits", error);
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await readProducts();
  return [
    ...PAGES.map((path) => ({ url: `${SITE_URL}${path}` })),
    ...products.map(({ slug, updatedAt, category }) => ({ url: `${SITE_URL}${productPath(category.site, slug)}`, lastModified: updatedAt })),
  ];
}
