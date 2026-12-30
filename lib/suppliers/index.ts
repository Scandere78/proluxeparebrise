import "server-only";
import sharp from "sharp";
import { db } from "@/lib/db";
import { slugify } from "@/lib/format";
import { freeSlug } from "@/lib/product-slug";
import {
  fromCsv, fromProductPage, fromShopify, fromWooCommerce, salePrice, type SupplierProduct,
} from "@/lib/suppliers/parse";
import { parsePublicUrl, RefusedError, safeFetch, SupplierError, type Fetched } from "@/lib/suppliers/safe-fetch";

const MAX_ITEMS = 2000;
const READ_TIME = 45_000;

/** Ce qui manque au catalogue lu : rien, la suite que le site n'a pas donnée, ou ce qui dépasse MAX_ITEMS. */
type Missing = "" | "suite" | "plafond";
type Catalogue = { items: SupplierProduct[]; missing: Missing };

function json(page: Fetched): unknown {
  try {
    return JSON.parse(page.body.toString("utf8"));
  } catch {
    return null;
  }
}

/** Demande les pages jusqu'à la première vide, au plafond, ou à la fin du temps imparti. Ce qui est lu est gardé. */
async function readPages(
  first: SupplierProduct[],
  pageUrl: (page: number) => URL,
  parse: (data: unknown, base: URL) => SupplierProduct[],
  deadline: number,
): Promise<Catalogue> {
  const items = [...first];
  for (let page = 2; items.length < MAX_ITEMS && page <= 25; page++) {
    const url = pageUrl(page);
    let data: unknown;
    try {
      data = json(await safeFetch(url, { deadline }));
    } catch (error) {
      if (!(error instanceof SupplierError)) throw error;
      return { items, missing: "suite" };
    }
    if (data === null) return { items, missing: "suite" }; // Une page d'erreur à la place du catalogue.
    const next = parse(data, url);
    if (next.length === 0) return { items, missing: "" };
    items.push(...next);
  }
  return { items, missing: "plafond" };
}

/** Une adresse suffit : fichier CSV, boutique Shopify ou boutique WooCommerce, on essaie dans cet ordre. */
export async function readCatalogue(address: string): Promise<Catalogue> {
  const url = parsePublicUrl(address);
  const deadline = Date.now() + READ_TIME;
  const isFile = /\.(csv|txt)$/i.test(url.pathname) || /csv/i.test(url.search);
  if (isFile || url.pathname.length > 1) {
    const page = await safeFetch(url, { maxBytes: 8_000_000, deadline });
    if (isFile || /csv|text\/plain/.test(page.type)) {
      const utf8 = page.body.toString("utf8");
      const text = utf8.includes("\ufffd") ? page.body.toString("latin1") : utf8;
      const items = fromCsv(text, url);
      if (items.length) return clean({ items, missing: "" });
      throw new SupplierError("Il manque une colonne nom ou référence dans ce fichier.");
    }
  }

  const shopify = (page: number) => new URL(`/products.json?limit=250&page=${page}`, url);
  const woo = (page: number) => new URL(`/wp-json/wc/store/v1/products?per_page=100&page=${page}`, url);
  let refused: SupplierError | null = null;
  for (const [pageUrl, parse] of [[shopify, fromShopify], [woo, fromWooCommerce]] as const) {
    let first: SupplierProduct[] = [];
    try {
      const page = await safeFetch(pageUrl(1), { deadline });
      first = parse(json(page), page.url);
    } catch (error) {
      if (!(error instanceof SupplierError)) throw error;
      if (error instanceof RefusedError) refused = error;
      continue; // Pas ce type de boutique : on essaie le suivant.
    }
    if (first.length) return clean(await readPages(first, pageUrl, parse, deadline));
  }
  if (refused) throw refused;
  throw new SupplierError(
    "Ce site ne donne pas son catalogue. Demandez le lien d'un fichier CSV à votre fournisseur, ou ajoutez les pièces une par une avec leur lien.",
  );
}

function clean({ items, missing }: Catalogue): Catalogue {
  const seen = new Set<string>();
  const unique = items.filter(
    (item) => item.name && item.externalId && !seen.has(item.externalId) && seen.add(item.externalId),
  );
  return { items: unique.slice(0, MAX_ITEMS), missing: unique.length > MAX_ITEMS ? "plafond" : missing };
}

/** Remplace le catalogue lu, sans perdre le lien vers les pièces déjà mises en boutique. */
export async function syncSupplier(id: string) {
  const supplier = await db.supplier.findUniqueOrThrow({ where: { id } });
  const { items, missing } = await readCatalogue(supplier.url);
  // Un catalogue déjà lu ne se remplace pas par un morceau : les pièces non relues disparaîtraient.
  if (missing === "suite" && supplier.syncedAt) {
    throw new SupplierError("Le site n'a pas donné tout son catalogue. Rien n'a changé ici, réessayez plus tard.");
  }
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Supplier" WHERE "id" = ${id} FOR UPDATE`;
    const linked = await tx.supplierItem.findMany({
      where: { supplierId: id, productId: { not: null } },
      select: { externalId: true, productId: true },
    });
    const products = new Map(linked.map((item) => [item.externalId, item.productId]));
    await tx.supplierItem.deleteMany({ where: { supplierId: id } });
    await tx.supplierItem.createMany({
      data: items.map((item) => ({ ...item, supplierId: id, productId: products.get(item.externalId) ?? null })),
    });
    await tx.supplier.update({ where: { id }, data: { syncedAt: new Date() } });
  }, { timeout: 20_000 });
  return { count: items.length, missing };
}

export async function readProductLink(link: string) {
  const page = await safeFetch(link, { maxBytes: 4_000_000, accept: "text/html" });
  const product = fromProductPage(page.body.toString("utf8"), page.url);
  if (!product) throw new SupplierError("Pas de fiche produit lisible sur cette page. Vérifiez le lien.");
  return product;
}

/** Une photo absente ou refusée n'empêche pas de créer la fiche. */
async function copyImage(productId: string, link: string) {
  if (!link) return;
  try {
    const { body } = await safeFetch(link, { maxBytes: 8_000_000, accept: "image/webp,image/jpeg,image/png" });
    const data = await sharp(body, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize(1400, 1400, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    await db.productImage.create({ data: { productId, data: new Uint8Array(data) } });
  } catch (error) {
    console.warn("Photo du fournisseur non reprise", error instanceof Error ? error.message : error);
  }
}

export const SEPARATE = "a-part";
type Taken = { id: string; name: string; brand: string };

/**
 * La fiche arrive masquée, texte et photo remplis : l'atelier pose son prix, puis la publie.
 * Deux marques peuvent porter la même référence : on ne rattache seul que si la marque est la même.
 */
export async function createFromSupplier(
  item: SupplierProduct,
  marginPercent: number,
  choice = "",
): Promise<{ id: string } | { taken: Taken }> {
  const taken = item.reference
    ? await db.product.findUnique({ where: { reference: item.reference }, select: { id: true, name: true, brand: true } })
    : null;
  if (taken && choice !== SEPARATE) {
    const sameBrand = item.brand !== "" && slugify(item.brand) === slugify(taken.brand);
    return sameBrand || choice === taken.id ? { id: taken.id } : { taken };
  }
  const category = await db.category.upsert({
    where: { slug: "a-classer" },
    update: {},
    create: { slug: "a-classer", name: "À classer", site: "PIECES", position: 999 },
  });
  const { id } = await db.product.create({
    data: {
      name: item.name,
      brand: item.brand,
      reference: taken ? null : item.reference || null,
      description: item.description,
      slug: await freeSlug([item.brand, item.name].join(" ")),
      priceCents: salePrice(item, marginPercent),
      categoryId: category.id,
      published: false,
    },
    select: { id: true },
  });
  await copyImage(id, item.imageUrl);
  return { id };
}
