import "server-only";
import { INVOICE_TO_COLLECT } from "@/lib/admin/list";
import { PARTS } from "@/lib/admin/parts-work";
import { monthlyRevenue } from "@/lib/admin/revenue";
import { db } from "@/lib/db";
import type { Site } from "@/lib/generated/prisma/enums";
import { UNNAMED } from "@/lib/unnamed";

const CALLS_SHOWN = 2;

/** Les chiffres de l'accueil du téléphone : l'argent du mois, puis ce qui attend dans ce garage. */
export async function readPhoneSums(site: Site) {
  const onStock = site === "PIECES";
  const [revenue, due, unpriced, unnamed, calls] = await Promise.all([
    monthlyRevenue(site),
    onStock ? null : db.invoice.aggregate({ where: { ...INVOICE_TO_COLLECT, site }, _sum: { totalCents: true, depositCents: true } }),
    onStock ? db.product.count({ where: { ...PARTS, priceCents: 0 } }) : 0,
    onStock ? db.product.count({ where: { ...PARTS, name: UNNAMED } }) : 0,
    // Seul le pare-brise vit au téléphone : ailleurs, le bouton du calendrier suffit.
    site === "PROLUXE"
      ? db.appointment.findMany({
          where: { site, status: "NOUVEAU" },
          orderBy: { createdAt: "asc" },
          take: CALLS_SHOWN,
          select: { id: true, service: true, vehicle: true, contactName: true, customer: { select: { name: true, phone: true } } },
        })
      : [],
  ]);
  return {
    billedCents: revenue.current.at(-1) ?? 0,
    dueCents: (due?._sum.totalCents ?? 0) - (due?._sum.depositCents ?? 0),
    unpriced,
    unnamed,
    calls,
  };
}
