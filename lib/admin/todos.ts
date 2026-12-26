import "server-only";
import { INVOICE_TO_GIVE } from "@/lib/admin/list";
import { db } from "@/lib/db";
import { formatDateTime, formatEuros } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";
import { isMailReady } from "@/lib/mail";

export type Todo = {
  id: string;
  kind: "open" | "invoice" | "order";
  site: Site;
  title: string;
  detail: string;
  action: string;
  href: string;
};

const SHOWN = 5;

/** Ce que l'atelier doit faire, du plus ancien au plus récent, tous sujets mêlés. */
export async function readTodos(site: Site | undefined, dayStart: Date) {
  const requests = { status: "NOUVEAU" as const, site };
  const late = { status: "CONFIRME" as const, site, scheduledAt: { lt: dayStart } };
  const unbilled = {
    status: "TERMINE" as const,
    site,
    // Un travail fini depuis plus d'un mois sans facture n'en attend plus.
    scheduledAt: { gte: new Date(dayStart.getTime() - 30 * 86_400_000) },
    invoices: { none: { kind: "FACTURE" as const, creditedById: null } },
  };
  const unsent = { ...INVOICE_TO_GIVE, site };
  const orders = { status: "NOUVELLE" as const };
  const withShop = site !== "PROLUXE";

  const car = { include: { customer: { select: { name: true } } }, take: SHOWN } as const;
  const [asked, overdue, done, invoices, toPrepare, ...counts] = await Promise.all([
    db.appointment.findMany({ where: requests, orderBy: { createdAt: "asc" }, ...car }),
    db.appointment.findMany({ where: late, orderBy: { scheduledAt: "asc" }, ...car }),
    db.appointment.findMany({ where: unbilled, orderBy: { scheduledAt: "asc" }, ...car }),
    db.invoice.findMany({
      where: unsent,
      orderBy: { issuedAt: "asc" },
      select: { id: true, site: true, number: true, buyerName: true, buyerEmail: true, totalCents: true, issuedAt: true },
      take: SHOWN,
    }),
    withShop
      ? db.order.findMany({
          where: orders,
          orderBy: { createdAt: "asc" },
          include: { customer: { select: { name: true } }, items: { select: { name: true, quantity: true } } },
          take: SHOWN,
        })
      : [],
    db.appointment.count({ where: requests }),
    db.appointment.count({ where: late }),
    db.appointment.count({ where: unbilled }),
    db.invoice.count({ where: unsent }),
    withShop ? db.order.count({ where: orders }) : 0,
  ]);

  const what = (a: (typeof asked)[number]) => [a.vehicle || a.plate, a.service].filter(Boolean).join(", ");
  const todos: (Todo & { at: Date })[] = [
    ...asked.map((a) => ({
      id: a.id,
      kind: "open" as const,
      site: a.site,
      at: a.createdAt,
      title: `Rappeler ${a.customer.name}`,
      detail: what(a),
      action: "Voir",
      href: `/admin/rendez-vous/${a.id}`,
    })),
    ...overdue.map((a) => ({
      id: a.id,
      kind: "open" as const,
      site: a.site,
      at: a.scheduledAt!,
      title: `Clore ${a.vehicle || a.plate || a.customer.name}`,
      detail: `${a.service}, prévu le ${formatDateTime(a.scheduledAt!)}`,
      action: "Clore",
      href: `/admin/rendez-vous/${a.id}`,
    })),
    ...done.map((a) => ({
      id: a.id,
      kind: "open" as const,
      site: a.site,
      at: a.scheduledAt!,
      title: `Facturer ${a.customer.name}`,
      detail: what(a),
      action: "Facturer",
      href: `/admin/rendez-vous/${a.id}`,
    })),
    // Sans adresse ou sans boîte mail reliée, le bouton d'envoi échouerait : on ouvre la facture et son PDF.
    ...invoices.map((i) => ({ ...i, byMail: i.buyerEmail !== "" && isMailReady(i.site) })).map((i) => ({
      id: i.id,
      kind: i.byMail ? ("invoice" as const) : ("open" as const),
      site: i.site,
      at: i.issuedAt,
      title: `${i.byMail ? "Envoyer" : "Remettre"} la facture de ${i.buyerName}`,
      detail: `${i.number}, ${formatEuros(i.totalCents)}`,
      action: i.byMail ? "Envoyer" : "Ouvrir",
      href: `/admin/factures/${i.id}`,
    })),
    ...toPrepare.map((o) => ({
      id: o.id,
      kind: "order" as const,
      site: "CENTRALE" as const,
      at: o.createdAt,
      title: `Préparer la commande de ${o.customer.name}`,
      detail: o.items.map((item) => `${item.quantity} × ${item.name}`).join(", "),
      action: "C'est prêt",
      href: `/admin/commandes?numero=${o.number}`,
    })),
  ];
  return {
    total: counts.reduce((sum, count) => sum + count, 0),
    todos: todos
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .slice(0, SHOWN)
      .map(({ id, kind, site: garage, title, detail, action, href }): Todo => ({ id, kind, site: garage, title, detail, action, href })),
  };
}
