import "server-only";
import { customerSearch, customersOf, plateSearch } from "@/lib/admin/list";
import { readCode, spotCode } from "@/lib/barcode";
import { db } from "@/lib/db";
import { formatDateTime, formatEuros, productLabel } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";
import { literal } from "@/lib/like";
import { formatPhone } from "@/lib/validation";

export type SearchHit = { group: string; href: string; title: string; detail: string };

const PER_GROUP = 5;

/** Voitures, clients, factures, commandes et produits en une recherche, dans le garage affiché. */
export async function searchAdmin(raw: string, site?: Site): Promise<SearchHit[]> {
  const q = raw.trim().slice(0, 60);
  if (q.length < 2) return [];
  const contains = { contains: literal(q), mode: "insensitive" as const };
  const plates = plateSearch(q);
  const customer = customerSearch(q);
  const orderNumber = /^\d{1,7}$/.test(q) ? [{ number: Number(q) }] : [];
  const withShop = site !== "PROLUXE";

  const [cars, customers, invoices, orders, products] = await Promise.all([
    db.appointment.findMany({
      where: { site, OR: [...plates, { vehicle: contains }, { customer }] },
      include: { customer: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
      take: PER_GROUP,
    }),
    db.customer.findMany({
      where: { AND: [customer ?? {}, site ? customersOf(site) : {}] },
      orderBy: { updatedAt: "desc" },
      take: PER_GROUP,
    }),
    db.invoice.findMany({
      where: { site, OR: [{ number: contains }, { buyerName: contains }, ...plates] },
      select: { id: true, number: true, buyerName: true, totalCents: true },
      orderBy: { issuedAt: "desc" },
      take: PER_GROUP,
    }),
    !site || site === "CENTRALE"
      ? db.order.findMany({
          where: { OR: [...orderNumber, { customer }] },
          include: { customer: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: PER_GROUP,
        })
      : [],
    withShop
      ? db.product.findMany({
          where: { category: site && { site }, OR: [{ name: contains }, { brand: contains }, { reference: contains }, { barcode: readCode(q) }] },
          omit: { description: true },
          include: { spot: true },
          orderBy: { updatedAt: "desc" },
          take: PER_GROUP,
        })
      : [],
  ]);

  return [
    ...cars.map((a) => ({
      group: "Voitures",
      href: `/admin/rendez-vous/${a.id}`,
      title: [a.vehicle, a.plate].filter(Boolean).join(" ") || a.service,
      detail: [a.customer.name, a.scheduledAt && formatDateTime(a.scheduledAt)].filter(Boolean).join(", "),
    })),
    ...customers.map((c) => ({
      group: "Clients",
      href: `/admin/clients/${c.id}`,
      title: c.name,
      detail: formatPhone(c.phone),
    })),
    ...invoices.map((i) => ({
      group: "Factures",
      href: `/admin/factures/${i.id}`,
      title: i.number,
      detail: `${i.buyerName}, ${formatEuros(i.totalCents)}`,
    })),
    ...orders.map((o) => ({
      group: "Commandes",
      href: `/admin/commandes?numero=${o.number}`,
      title: `Commande ${o.number}`,
      detail: `${o.customer.name}, ${formatEuros(o.totalCents)}`,
    })),
    ...products.map((p) => ({
      group: "Produits",
      href: `/admin/produits/${p.id}`,
      title: productLabel(p),
      detail: `${p.priceCents ? formatEuros(p.priceCents) : "Sans prix"}, ${p.stock} en stock${p.spot ? `, étagère ${spotCode(p.spot)}` : ""}`,
    })),
  ];
}
