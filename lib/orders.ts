import "server-only";
import type { z } from "zod";
import { db } from "@/lib/db";
import { retryOnDuplicate } from "@/lib/duplicate";
import { productLabel } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { OrderStatus } from "@/lib/generated/prisma/enums";
import { isPaid, TERMS_VERSION } from "@/lib/terms";
import type { orderSchema } from "@/lib/validation";

export class OrderError extends Error {}
export class OutOfStockError extends OrderError {}

/**
 * Réserve le stock et crée la commande d'un bloc. La baisse de stock porte sa
 * propre condition : deux clients sur le dernier pneu, un seul l'obtient.
 */
export async function placeOrder(input: Omit<z.infer<typeof orderSchema>, "terms">) {
  const quantities = new Map<string, number>();
  for (const { id, quantity } of input.items) quantities.set(id, (quantities.get(id) ?? 0) + quantity);
  // Ordre stable : deux réservations croisées ne se bloquent pas l'une l'autre.
  const ids = [...quantities.keys()].sort();

  return retryOnDuplicate(() => db.$transaction(async (tx) => {
    const lines = [];
    for (const id of ids) {
      const quantity = quantities.get(id)!;
      const product = await tx.product.findFirst({ where: { id, published: true, category: { site: "CENTRALE" } } });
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
        // Payer en ligne conclut la vente : la commande attend d'abord la réponse de Stripe.
        ...(input.payNow && { status: "PAIEMENT" as const, termsVersion: TERMS_VERSION }),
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

/** Remet en rayon les articles d'une commande. Un article supprimé depuis ne compte plus. */
export async function restock(tx: Prisma.TransactionClient, items: { productId: string | null; quantity: number }[]) {
  for (const { productId, quantity } of items) {
    if (productId) await tx.product.updateMany({ where: { id: productId }, data: { stock: { increment: quantity } } });
  }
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
    if (order.status === "PAIEMENT" || status === "PAIEMENT") {
      throw new OrderError("Le client est en train de payer cette commande. Attendez une demi-heure.");
    }
    if (order.refundedAt) throw new OrderError("Cette commande est remboursée, elle ne se rouvre plus.");
    if (order.withdrawalDue && (status === "PRETE" || status === "RETIREE")) throw new OrderError("Le client vient de renoncer à cette commande. Remboursez-la.");
    const cancels = status === "ANNULEE";
    if (cancels && isPaid(order)) throw new OrderError("Cette commande est payée en ligne. Utilisez « Annuler et rembourser ».");
    if (cancels && (await tx.invoice.count({ where: { orderId: id, kind: "FACTURE", creditedById: null } }))) {
      throw new OrderError("Cette commande est facturée. Annulez d'abord sa facture par un avoir.");
    }
    if (cancels || order.status === "ANNULEE") {
      if (cancels) await restock(tx, order.items);
      else {
        for (const { productId, quantity, name } of order.items) {
          if (!productId) continue;
          const { count } = await tx.product.updateMany({
            where: { id: productId, stock: { gte: quantity } },
            data: { stock: { decrement: quantity } },
          });
          if (count === 0) throw new OutOfStockError(`Plus assez de stock pour « ${name} ».`);
        }
      }
    }
    await tx.order.update({ where: { id }, data: { status, pickedUpAt: status === "RETIREE" ? new Date() : null } });
  });
}
