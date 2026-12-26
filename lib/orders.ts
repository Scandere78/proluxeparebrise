import "server-only";
import type { z } from "zod";
import { db } from "@/lib/db";
import { retryOnDuplicate } from "@/lib/duplicate";
import { productLabel } from "@/lib/format";
import type { OrderStatus } from "@/lib/generated/prisma/enums";
import type { orderSchema } from "@/lib/validation";

export class OrderError extends Error {}
export class OutOfStockError extends OrderError {}

/**
 * Réserve le stock et crée la commande d'un bloc. La baisse de stock porte sa
 * propre condition : deux clients sur le dernier pneu, un seul l'obtient.
 */
export async function placeOrder(input: z.infer<typeof orderSchema>) {
  const quantities = new Map<string, number>();
  for (const { id, quantity } of input.items) quantities.set(id, (quantities.get(id) ?? 0) + quantity);
  // Ordre stable : deux réservations croisées ne se bloquent pas l'une l'autre.
  const ids = [...quantities.keys()].sort();

  return retryOnDuplicate(() => db.$transaction(async (tx) => {
    const lines = [];
    for (const id of ids) {
      const quantity = quantities.get(id)!;
      const product = await tx.product.findFirst({ where: { id, published: true } });
      if (!product) throw new OutOfStockError("Un article de votre sélection n'est plus en vente.");
      const { count } = await tx.product.updateMany({
        where: { id, published: true, stock: { gte: quantity } },
        data: { stock: { decrement: quantity } },
      });
      if (count === 0) {
        throw new OutOfStockError(`Plus assez de stock pour « ${productLabel(product)} ». Ajustez la quantité.`);
      }
      lines.push({ productId: id, name: productLabel(product), unitCents: product.priceCents, quantity });
    }
    return tx.order.create({
      data: {
        withFitting: input.withFitting,
        message: input.message,
        contactName: input.name,
        contactEmail: input.email,
        totalCents: lines.reduce((sum, line) => sum + line.unitCents * line.quantity, 0),
        items: { create: lines },
        customer: {
          connectOrCreate: {
            where: { phone: input.phone },
            create: { phone: input.phone, name: input.name, email: input.email },
          },
        },
      },
    });
  }));
}

/**
 * Annuler rend les articles au stock, revenir sur une annulation les reprend.
 * `seen` est le statut affiché à l'écran : s'il a changé depuis, on ne touche à rien.
 */
export async function setOrderStatus(id: string, status: OrderStatus, seen?: string) {
  await db.$transaction(async (tx) => {
    // Verrou de ligne : un double clic ne rend pas le stock deux fois.
    await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${id} FOR UPDATE`;
    const order = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
    if (order.status === status) return;
    if (seen !== undefined && order.status !== seen) {
      throw new OrderError("Cette commande a changé entre-temps, rien n'a été modifié. Vérifiez son statut.");
    }
    const cancels = status === "ANNULEE";
    if (cancels && (await tx.invoice.count({ where: { orderId: id, kind: "FACTURE", creditedById: null } }))) {
      throw new OrderError("Cette commande est facturée. Annulez d'abord sa facture par un avoir.");
    }
    if (cancels || order.status === "ANNULEE") {
      for (const { productId, quantity, name } of order.items) {
        if (!productId) continue;
        const { count } = await tx.product.updateMany({
          where: { id: productId, ...(cancels ? {} : { stock: { gte: quantity } }) },
          data: { stock: { increment: cancels ? quantity : -quantity } },
        });
        if (count === 0) throw new OutOfStockError(`Plus assez de stock pour « ${name} ».`);
      }
    }
    await tx.order.update({ where: { id }, data: { status, pickedUpAt: status === "RETIREE" ? new Date() : null } });
  });
}
