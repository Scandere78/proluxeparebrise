import "server-only";
import { db } from "@/lib/db";
import { PART_TO_STORE } from "@/lib/storage";
import { READY_TO_SELL, UNNAMED } from "@/lib/unnamed";

export const PARTS = { category: { site: "PIECES" as const } };

/** Ce qui manque aux pièces pour être vendues, puis ce qu'il faut racheter. */
export async function readPartsWork() {
  const [requests, unnamed, unpriced, toStore, ready, low] = await Promise.all([
    db.appointment.count({ where: { site: "PIECES", status: "NOUVEAU" } }),
    db.product.count({ where: { ...PARTS, name: UNNAMED } }),
    db.product.count({ where: { ...PARTS, priceCents: 0 } }),
    db.product.count({ where: { AND: [PARTS, PART_TO_STORE] } }),
    db.product.count({ where: READY_TO_SELL }),
    db.product.count({ where: { ...PARTS, published: true, stock: { lte: 2 } } }),
  ]);
  const list = "/admin/produits?statut=";
  return [
    { label: "Demandes de clients", value: requests, href: "/admin/rendez-vous?statut=NOUVEAU" },
    { label: "Pièces à nommer", value: unnamed, href: `/admin/produits?q=${encodeURIComponent(UNNAMED)}` },
    { label: "Pièces sans prix", value: unpriced, href: `${list}prix` },
    { label: "Pièces à ranger", value: toStore, href: `${list}ranger` },
    { label: "Prêtes à mettre en ligne", value: ready, href: `${list}prets` },
    { label: "Stock bas", value: low, href: `${list}bas&tri=stock` },
  ];
}

/** Ce que contiennent les armoires, au prix de vente. */
export async function readPartsStock() {
  const [stock] = await db.$queryRaw<{ references: number; pieces: number; cents: number }[]>`
    SELECT count(*)::int AS "references", coalesce(sum(p."stock"), 0)::int AS "pieces", coalesce(sum(p."stock"::bigint * p."priceCents"), 0)::float8 AS "cents"
    FROM "Product" p JOIN "Category" c ON c."id" = p."categoryId" WHERE c."site" = 'PIECES'`;
  return stock;
}
