import "server-only";
import { INVOICE_TO_COLLECT, ORDER_TO_REFUND } from "@/lib/admin/list";
import { db } from "@/lib/db";
import type { Site } from "@/lib/generated/prisma/enums";
import { PART_TO_STORE } from "@/lib/storage";

export type Counts = Awaited<ReturnType<typeof readCounts>>;

/** Ce qui attend le garage : pastilles du téléphone, liste « À faire » de l'ordinateur. */
export async function readCounts(garage: Site | null) {
  const site = garage ?? undefined;
  const shop = { category: { site: garage && garage !== "PROLUXE" ? garage : undefined } };
  const [requests, orders, unpaid, toStore, low, newOrders, refunds] = await Promise.all([
    db.appointment.count({ where: { status: "NOUVEAU", site } }),
    db.order.count({ where: { OR: [{ status: "NOUVELLE" }, ORDER_TO_REFUND] } }),
    db.invoice.count({ where: { ...INVOICE_TO_COLLECT, site } }),
    db.product.count({ where: { AND: [shop, PART_TO_STORE] } }),
    db.product.count({ where: { ...shop, published: true, stock: { lte: 2 } } }),
    db.order.count({ where: { status: "NOUVELLE" } }),
    db.order.count({ where: ORDER_TO_REFUND }),
  ]);
  return { requests, orders, unpaid, toStore, low, newOrders, refunds };
}
