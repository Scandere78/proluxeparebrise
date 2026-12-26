import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteCustomer } from "@/app/actions/admin";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { CustomerForm } from "@/components/admin/customer-form";
import { APPOINTMENT_STATUS, ORDER_STATUS } from "@/lib/admin/labels";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatEuros, telHref } from "@/lib/format";
import { formatPhone } from "@/lib/validation";

const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const found = await db.customer.findUnique({
    where: { id: (await params).id },
    include: {
      orders: { orderBy: { createdAt: "desc" }, take: 30, include: { items: true } },
      appointments: { orderBy: { createdAt: "desc" }, take: 30 },
      invoices: { orderBy: { issuedAt: "desc" }, take: 30, omit: { pdf: true } },
    },
  });
  if (!found) notFound();
  const { orders, appointments, invoices, ...customer } = found;

  // Une seule histoire, du plus récent au plus ancien, au lieu de trois listes à recouper.
  const history = [
    ...appointments.map((a) => ({
      id: a.id,
      at: a.scheduledAt ?? a.createdAt,
      href: `/admin/rendez-vous/${a.id}`,
      title: [a.service, a.vehicle, a.plate].filter(Boolean).join(", "),
      detail: `Rendez-vous ${APPOINTMENT_STATUS[a.status].toLowerCase()}`,
    })),
    ...orders.map((o) => ({
      id: o.id,
      at: o.createdAt,
      href: `/admin/commandes?numero=${o.number}`,
      title: o.items.map((item) => `${item.quantity} × ${item.name}`).join(", "),
      detail: `Commande ${ORDER_STATUS[o.status].toLowerCase()}, ${formatEuros(o.totalCents)}`,
    })),
    ...invoices.map((i) => ({
      id: i.id,
      at: i.issuedAt,
      href: `/admin/factures/${i.id}`,
      title: `${i.kind === "AVOIR" ? "Avoir" : "Facture"} ${i.number}`,
      detail: formatEuros(i.totalCents),
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <>
      <Link href="/admin/clients" className="link inline-block py-2">
        Clients
      </Link>
      <h1 className="title title-lg mt-2">{customer.name}</h1>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <a href={telHref(customer.phone)} className="btn btn-action">
          Appeler le {formatPhone(customer.phone)}
        </a>
        <Link scroll={false} href={`/admin/rendez-vous/nouveau?client=${customer.id}`} className="btn btn-line">
          Rendez-vous
        </Link>
        <Link href={`/admin/factures/nouvelle?client=${customer.id}`} className="btn btn-line">
          Facture
        </Link>
      </div>

      <section className="mt-14">
        <h2 className="title title-md">Son historique</h2>
        {history.length ? (
          <ul className="mt-3 divide-y divide-line">
            {history.map((event) => (
              <li key={event.id}>
                <Link href={event.href} className="row">
                  <span className="min-w-0 flex-1">
                    <span className="row-title">{event.title}</span>
                    <span className="row-detail">{event.detail}</span>
                  </span>
                  <span className="shrink-0 text-dim">{date.format(event.at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-dim">Pas encore de visite.</p>
        )}
      </section>

      <section className="mt-14">
        <h2 className="title title-md mb-6">Ses coordonnées</h2>
        <CustomerForm customer={customer} />
      </section>
      <div className="mt-10 border-t border-line pt-6">
        <ConfirmButton
          label="Effacer ce client"
          title={`Effacer ${customer.name} ?`}
          text="Sa fiche, ses commandes et ses rendez-vous disparaissent pour de bon. Ses factures restent, la loi oblige à les garder dix ans."
          action={deleteCustomer.bind(null, customer.id)}
        />
      </div>
    </>
  );
}
