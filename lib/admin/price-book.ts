import "server-only";
import type { PriceBook } from "@/components/admin/invoice-lines";
import { db } from "@/lib/db";
import type { Site } from "@/lib/generated/prisma/enums";
import { productLabel } from "@/lib/format";
import { invoiceLinesSchema } from "@/lib/invoice-math";

const euros = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/** Dernier prix pratiqué pour chaque désignation, puis les articles en stock de sa boutique. */
export async function readPriceBook(site: Site): Promise<PriceBook> {
  const [invoices, products] = await Promise.all([
    db.invoice.findMany({
      where: { site, kind: "FACTURE", creditedById: null },
      orderBy: { issuedAt: "desc" },
      select: { lines: true },
      take: 200,
    }),
    site !== "PROLUXE"
      ? db.product.findMany({
          // Une pièce reprise d'un fournisseur sans prix attend encore le sien.
          where: { priceCents: { gt: 0 }, category: { site } },
          select: { brand: true, name: true, width: true, height: true, diameter: true, loadSpeed: true, priceCents: true },
          orderBy: { updatedAt: "desc" },
          take: 300,
        })
      : [],
  ]);
  const book = new Map<string, string>();
  for (const { lines } of invoices) {
    for (const { label, unitCents } of invoiceLinesSchema.parse(lines)) {
      if (unitCents > 0 && !book.has(label)) book.set(label, euros(unitCents));
    }
  }
  for (const product of products) {
    const label = productLabel(product);
    if (!book.has(label)) book.set(label, euros(product.priceCents));
  }
  return [...book].map(([label, price]) => ({ label, price }));
}
