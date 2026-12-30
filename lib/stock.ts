import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";

export class StaleStockError extends Error {}

/** On n'écrase le stock que s'il vaut encore ce que l'atelier avait à l'écran. */
export async function moveStock(client: Prisma.TransactionClient, id: string, seen: number, stock: number) {
  if (seen !== stock && !(await correctStock(client, id, seen, stock))) throw new StaleStockError();
}

/**
 * Rend faux quand le stock avait changé. Pendant un comptage, les boîtes pas encore scannées confirment
 * la quantité corrigée ; une fois toutes scannées, les suivantes s'ajoutent.
 */
export async function correctStock(client: Prisma.TransactionClient, id: string, seen: number, stock: number) {
  const done = await client.product.updateMany({ where: { id, stock: seen, counted: { gte: seen } }, data: { stock, countBase: 0 } });
  if (done.count) return true;
  const { count } = await client.product.updateMany({ where: { id, stock: seen, counted: { lt: seen } }, data: { stock, countBase: stock } });
  return count > 0;
}
