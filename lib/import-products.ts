import "server-only";
import { db } from "@/lib/db";
import { slugify } from "@/lib/format";
import { readProductCsv } from "@/lib/product-import";
import { moveStock, StaleStockError } from "@/lib/stock";

export type SeenStocks = Record<string, number>;

const readExisting = (references: string[]) =>
  db.product.findMany({
    where: { reference: { in: references } },
    select: { id: true, reference: true, name: true, stock: true, beforeCents: true },
  });

/** Un code-barres déjà pris ailleurs écarte sa ligne : seule, elle ferait échouer tout le fichier. */
async function readList(source: string) {
  const { rows, errors } = readProductCsv(source);
  const owners = await db.product.findMany({
    where: { barcode: { in: rows.flatMap(({ barcode }) => barcode ?? []) } },
    select: { barcode: true, reference: true, name: true },
  });
  const ownerOf = new Map(owners.map((owner) => [owner.barcode, owner]));
  const kept = rows.filter(({ barcode, reference }) => {
    const owner = barcode && ownerOf.get(barcode);
    if (!owner || owner.reference === reference) return true;
    errors.unshift(`Référence ${reference} : son code-barres est déjà sur « ${owner.name} » (${owner.reference ?? "sans référence"})`);
    return false;
  });
  return { rows: kept, errors };
}

/** Montre ce que le fichier va faire, dont chaque stock déjà en base qu'il remplace. */
export async function previewProducts(source: string) {
  const { rows, errors } = await readList(source);
  const existing = await readExisting(rows.map((row) => row.reference!));
  const planned = new Map(rows.map((row) => [row.reference, row.update.stock]));
  return {
    ready: rows.length,
    existing: existing.length,
    errors: errors.slice(0, 50),
    sample: rows.slice(0, 5).map(({ update: _update, ...row }) => row),
    seen: Object.fromEntries(existing.map((product) => [product.reference!, product.stock])) as SeenStocks,
    stockChanges: existing.flatMap(({ reference, name, stock }) => {
      const to = planned.get(reference);
      return to === undefined || to === stock ? [] : [{ reference: reference!, name, from: stock, to }];
    }),
  };
}

/** Une fiche existante ne reçoit que les colonnes présentes dans le fichier, sans être remise en ligne. */
export async function importProducts(source: string, seen: SeenStocks) {
  const { rows, errors } = await readList(source);
  const existing = new Map((await readExisting(rows.map((row) => row.reference!))).map((p) => [p.reference, p]));

  await db.$transaction(
    async (tx) => {
      const categories = new Map<string, string>();
      for (const { category } of rows) {
        const slug = slugify(category);
        if (categories.has(slug)) continue;
        const saved = await tx.category.upsert({
          where: { slug },
          update: {},
          create: { slug, name: category.slice(0, 60), position: 100 },
        });
        categories.set(slug, saved.id);
      }
      for (const { category, update, ...row } of rows) {
        const categoryId = categories.get(slugify(category))!;
        const known = existing.get(row.reference);
        if (!known) {
          const slug = [slugify([row.brand, row.name].join(" ")).slice(0, 50), slugify(row.reference!)].join("-");
          await tx.product.create({ data: { ...row, categoryId, slug } });
          continue;
        }
        const { stock, ...data } = update;
        // Un prix qui dépasse l'ancien prix barré rendrait la promotion fausse.
        const staleOffer = !("beforeCents" in data) && known.beforeCents !== null && known.beforeCents <= row.priceCents;
        await tx.product.update({
          where: { id: known.id },
          data: { ...data, categoryId, ...(staleOffer ? { beforeCents: null } : {}) },
        });
        if (stock === undefined) continue;
        const before = seen[row.reference!];
        if (!Number.isInteger(before)) throw new StaleStockError();
        await moveStock(tx, known.id, before, stock);
      }
    },
    { timeout: 45_000 },
  );
  return { total: rows.length, updated: existing.size, skipped: errors.length };
}
