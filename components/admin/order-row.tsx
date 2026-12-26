import Link from "next/link";
import { updateOrder } from "@/app/actions/admin";
import { AdminForm, AdminTextarea, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { GivenContact, StatusText } from "@/components/admin/list-parts";
import { ORDER_STATUS } from "@/lib/admin/labels";
import { newContact } from "@/lib/contact";
import { formatDateTime, formatEuros, telHref } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import { formatPhone } from "@/lib/validation";

export const ORDER_INCLUDE = {
  customer: true,
  items: true,
  invoices: { where: { kind: "FACTURE", creditedById: null }, select: { id: true, number: true } },
} satisfies Prisma.OrderInclude;

type Order = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

export function OrderRow({ order, open }: { order: Order; open?: boolean }) {
  const { customer, items } = order;
  const invoice = order.invoices[0];
  // Le prix du montage n'est pas dans la commande : cette facture-là se complète à la main.
  const canAutoInvoice = !invoice && !order.withFitting && Boolean(order.contactEmail || customer.email);
  return (
    <li>
      <details open={open} className="group">
        <summary className="row cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="row-title">
              {customer.name} <span className="font-medium text-dim">n° {order.number}</span>
            </span>
            <span className="row-detail">
              {items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}
              {order.withFitting && ", avec montage"}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block font-bold tabular-nums">{formatEuros(order.totalCents)}</span>
            <StatusText status={order.status} label={ORDER_STATUS[order.status]} />
          </span>
        </summary>
        <div className="grid gap-6 pb-8 pt-2 md:grid-cols-2 md:gap-10">
          <div className="space-y-3">
            <p>
              <a href={telHref(customer.phone)} className="link text-lg">
                {formatPhone(customer.phone)}
              </a>
              {customer.email && (
                <a href={`mailto:${customer.email}`} className="mt-1 block break-all underline">
                  {customer.email}
                </a>
              )}
            </p>
            <GivenContact values={newContact(order)} />
            <ul className="divide-y divide-line border-y border-line">
              {items.map((item) => (
                <li key={item.id} className="flex justify-between gap-4 py-2">
                  <span>
                    {item.quantity} × {item.name}
                  </span>
                  <span className="tabular-nums">{formatEuros(item.unitCents * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <p>Montage demandé : {order.withFitting ? "oui" : "non"}</p>
            {order.message && <p className="whitespace-pre-line rounded bg-mist p-4">{order.message}</p>}
            <p className="text-sm text-dim">Reçue le {formatDateTime(order.createdAt)}</p>
          </div>
          <AdminForm action={updateOrder} className="space-y-4">
            <input type="hidden" name="id" value={order.id} />
            <input type="hidden" name="seenStatus" value={order.status} />
            <AdminTextarea label="Note de l'atelier" name="adminNote" rows={3} maxLength={1000} defaultValue={order.adminNote} />
            <div className="flex flex-wrap gap-3">
              {order.status === "NOUVELLE" && (
                <SubmitButton name="status" value="PRETE">
                  Marquer prête
                </SubmitButton>
              )}
              {order.status === "PRETE" && (
                <>
                  {canAutoInvoice && (
                    <SubmitButton name="invoice" value="oui">
                      Retirée, envoyer la facture
                    </SubmitButton>
                  )}
                  <SubmitButton name="status" value="RETIREE" className={canAutoInvoice ? "btn btn-line" : undefined}>
                    {canAutoInvoice ? "Retirée sans facture" : "Marquer retirée"}
                  </SubmitButton>
                </>
              )}
              <SubmitButton className="btn btn-line">
                Garder la note
              </SubmitButton>
              {(order.status === "NOUVELLE" || order.status === "PRETE") && !invoice && (
                <SubmitButton name="status" value="ANNULEE" className="min-h-12 px-2 font-bold underline">
                  Annuler
                </SubmitButton>
              )}
              {(order.status === "ANNULEE" || order.status === "RETIREE") && (
                <SubmitButton name="status" value="NOUVELLE" className="min-h-12 px-2 font-bold underline">
                  Rouvrir
                </SubmitButton>
              )}
            </div>
            <FormStatus />
            {invoice ? (
              <Link href={`/admin/factures/${invoice.id}`} className="link inline-block py-2">
                Facture {invoice.number}
              </Link>
            ) : (
              order.status !== "ANNULEE" && (
                <Link href={`/admin/factures/nouvelle?commande=${order.id}`} className="link inline-block py-2">
                  Faire la facture
                </Link>
              )
            )}
          </AdminForm>
        </div>
      </details>
    </li>
  );
}
