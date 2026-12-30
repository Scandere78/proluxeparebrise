import "server-only";
import { compact } from "@/lib/barcode";
import { joinCounted } from "@/lib/count-parts";
import { db } from "@/lib/db";
import { slugify } from "@/lib/format";
import { readProductCsv } from "@/lib/product-import";
import { shopOf } from "@/lib/sites";
import { moveStock, StaleStockError } from "@/lib/stock";

export type SeenStocks = Record<string, number>;

type Row = ReturnType<typeof readProductCsv>["rows"][number];
const KNOWN = { id: true, reference: true, barcode: true, name: true, stock: true, beforeCents: true, priceCents: true, spotId: true, published: true } as const;

/** Ce qui désigne la ligne : sa référence, sinon son code-barres. */
const keyOf = ({ reference, barcode }: Pick<Row, "reference" | "barcode">) => reference ?? barcode!;

/**
 * Relie chaque ligne à la fiche qui existe déjà : même référence, à un espace près, ou même code-barres.
 * C'est ce qui donne leur nom et leur prix aux boîtes scannées en rayon avant l'arrivée de la liste.
 * Un code-barres déjà pris ailleurs écarte sa ligne : seule, elle ferait échouer tout le fichier.
 */
async function readList(source: string) {
  const { rows, errors } = readProductCsv(source);
  const codes = rows.flatMap(({ barcode }) => barcode ?? []);
  const wanted = [...new Set(rows.flatMap(({ reference }) => compact(reference ?? "") || []))];
  const same = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Product" WHERE upper(regexp_replace("reference", '[^A-Za-z0-9]', '', 'g')) = ANY(${wanted})`;
  const products = await db.product.findMany({ where: { OR: [{ id: { in: same.map(({ id }) => id) } }, { barcode: { in: codes } }] }, select: KNOWN });
  const byReference = (reference: string | null) => {
    if (!reference) return undefined;
    const close = products.filter((product) => product.reference && compact(product.reference) === compact(reference));
    return close.find((product) => product.reference === reference) ?? (close.length === 1 ? close[0] : undefined);
  };
  const taken = new Set<string>();
  const kept = rows.flatMap((row) => {
    const owner = products.find(({ barcode }) => barcode !== null && barcode === row.barcode);
    const named = byReference(row.reference);
    // Une boîte scannée, pas encore en vente : la liste sait mieux qu'internet ce qu'elle est.
    const isScanned = owner && !owner.published && owner.priceCents === 0;
    const isOther = owner && (named ? named.id !== owner.id : owner.reference !== null && row.reference !== null);
    const box = isScanned && named && named.id !== owner.id && named.barcode === null ? owner : undefined;
    if (isOther && !box && !(isScanned && !named)) {
      errors.unshift(`Référence ${row.reference} : son code-barres est déjà sur « ${owner.name} » (${owner.reference ?? "sans référence"})`);
      return [];
    }
    const known = named ?? owner;
    if (known && taken.has(known.id)) {
      errors.unshift(`Référence ${keyOf(row)} : deux lignes désignent « ${known.name} »`);
      return [];
    }
    if (known) taken.add(known.id);
    return [{ row, known, box }];
  });
  return { rows: kept, errors };
}

/** Montre ce que le fichier va faire, dont chaque stock déjà en base qu'il remplace. */
export async function previewProducts(source: string) {
  const { rows, errors } = await readList(source);
  const existing = rows.flatMap(({ row, known, box }) => (known ? [{ row, known, box }] : []));
  return {
    ready: rows.length,
    existing: existing.length,
    errors: errors.slice(0, 50),
    sample: rows.slice(0, 5).map(({ row: { update: _update, ...row } }) => row),
    seen: Object.fromEntries(existing.map(({ row, known }) => [keyOf(row), known.stock])) as SeenStocks,
    stockChanges: existing.flatMap(({ row, known, box }) => {
      const to = row.update.stock;
      return to === undefined || to === known.stock ? [] : [{ reference: keyOf(row), name: row.name, from: known.stock, to, shelved: (box ?? known).spotId !== null }];
    }),
  };
}

/** Une fiche existante ne reçoit que les colonnes présentes dans le fichier. `keepCounted` : le stock des pièces rangées a été compté boîte par boîte, il l'emporte. */
export async function importProducts(source: string, seen: SeenStocks, keepCounted = false) {
  const { rows, errors } = await readList(source);

  await db.$transaction(
    async (tx) => {
      const categories = new Map<string, string>();
      for (const { row: { category } } of rows) {
        const slug = slugify(category);
        if (categories.has(slug)) continue;
        const saved = await tx.category.upsert({
          where: { slug },
          update: {},
          create: { slug, name: category.slice(0, 60), site: shopOf(slug), position: 100 },
        });
        categories.set(slug, saved.id);
      }
      for (const { row: { category, update, ...row }, known, box } of rows) {
        const categoryId = categories.get(slugify(category))!;
        if (!known) {
          const slug = [slugify([row.brand, row.name].join(" ")).slice(0, 50), slugify(keyOf(row))].join("-");
          await tx.product.create({ data: { ...row, categoryId, slug } });
          continue;
        }
        const { stock, ...data } = update;
        const joined = box ? await joinCounted(tx, box.id, known.id) : known.stock;
        if (joined === null) throw new StaleStockError();
        // Un prix qui dépasse l'ancien prix barré rendrait la promotion fausse.
        const staleOffer = !("beforeCents" in data) && known.beforeCents !== null && known.beforeCents <= row.priceCents;
        await tx.product.update({
          where: { id: known.id },
          data: {
            ...data,
            categoryId,
            ...((known.reference === null || (!known.published && known.priceCents === 0)) && row.reference && { reference: row.reference }),
            ...(staleOffer ? { beforeCents: null } : {}),
            // Scannée en rayon, elle n'attendait que son prix. Une fiche masquée exprès a déjà le sien.
            ...(known.priceCents === 0 && { published: true }),
          },
        });
        if (stock === undefined || (keepCounted && (box ?? known).spotId !== null)) continue;
        const before = seen[keyOf(row)];
        if (!Number.isInteger(before) || (box && before !== known.stock)) throw new StaleStockError();
        await moveStock(tx, known.id, box ? joined : before, stock);
      }
    },
    { timeout: 45_000 },
  );
  return { total: rows.length, updated: rows.filter(({ known }) => known).length, skipped: errors.length };
}
