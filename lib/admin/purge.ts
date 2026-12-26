import "server-only";
import { db } from "@/lib/db";

/** Tient la promesse de la page Confidentialité : trois ans sans contact, la fiche s'efface. Les factures restent. */
export async function purgeOldCustomers() {
  const limit = new Date();
  limit.setFullYear(limit.getFullYear() - 3);
  await db.customer.deleteMany({
    where: {
      updatedAt: { lt: limit },
      orders: { none: { updatedAt: { gte: limit } } },
      appointments: { none: { updatedAt: { gte: limit } } },
      invoices: { none: { issuedAt: { gte: limit } } },
    },
  });
}
