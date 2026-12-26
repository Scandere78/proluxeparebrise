import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";

export class StaleStockError extends Error {}

/** On n'écrase le stock que s'il vaut encore ce que l'atelier avait à l'écran. */
export async function moveStock(client: Prisma.TransactionClient, id: string, seen: number, stock: number) {
  if (seen === stock) return;
  const { count } = await client.product.updateMany({ where: { id, stock: seen }, data: { stock } });
  if (count === 0) throw new StaleStockError();
}
