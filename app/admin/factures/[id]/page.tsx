import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelInvoice, handInvoice, resendInvoice } from "@/app/actions/admin-invoices";
import { ActionButton } from "@/components/admin/action-button";
import { Collect } from "@/components/admin/collect";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { InvoiceSheet } from "@/components/admin/invoice-sheet";
import { formatDateTime } from "@/lib/format";
import { invoiceLinesSchema } from "@/lib/invoice-math";
import { issuerSchema } from "@/lib/invoice-schemas";
import { isMailReady } from "@/lib/mail";
import { SITES } from "@/lib/sites";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ envoi?: string }> };

export default async function InvoicePage({ params, searchParams }: Props) {
  await requireAdmin();
  const [{ id }, { envoi }] = await Promise.all([params, searchParams]);
  const invoice = await db.invoice.findUnique({
    where: { id },
    omit: { pdf: true },
    include: { creditedBy: { select: { id: true, number: true } }, credits: { select: { id: true, number: true } } },
  });
  if (!invoice) notFound();
  const isCredit = invoice.kind === "AVOIR";
  const mailReady = isMailReady(invoice.site);
  const canSend = mailReady && invoice.buyerEmail !== "";

  return (
    <>
      <Link href="/admin/factures" className="link inline-block py-2">
        Factures
      </Link>
      <h1 className="title title-lg mt-2">
        {isCredit ? "Avoir" : "Facture"} {invoice.number}
      </h1>
      <p className="mt-2 text-lg text-dim">
        {SITES[invoice.site].name}, créé{isCredit ? "" : "e"} le {formatDateTime(invoice.issuedAt)}
      </p>

      {invoice.creditedBy && (
        <p className="mt-6 text-lg">
          Annulée par l&apos;avoir{" "}
          <Link href={`/admin/factures/${invoice.creditedBy.id}`} className="link">
            {invoice.creditedBy.number}
          </Link>
        </p>
      )}
      {invoice.credits && (
        <p className="mt-6 text-lg">
          Annule la facture{" "}
          <Link href={`/admin/factures/${invoice.credits.id}`} className="link">
            {invoice.credits.number}
          </Link>
        </p>
      )}

      <div className="mt-8 grid items-start gap-10 xl:grid-cols-[minmax(0,46rem)_minmax(16rem,1fr)] xl:gap-12">
        <InvoiceSheet
          site={invoice.site}
          isCredit={isCredit}
          number={invoice.number}
          issuedAt={invoice.issuedAt}
          serviceDate={invoice.serviceDate}
          seller={issuerSchema.parse(invoice.seller)}
          buyer={{
            name: invoice.buyerName,
            address: invoice.buyerAddress,
            siren: invoice.buyerSiren,
            vehicle: invoice.vehicle,
            plate: invoice.plate,
            code: invoice.buyerCode,
            vin: invoice.vin,
            firstRegistration: invoice.firstRegistration,
          }}
          paymentMethod={invoice.paymentMethod}
          depositCents={invoice.depositCents}
          lines={invoiceLinesSchema.parse(invoice.lines)}
        />
        <div className="max-xl:order-first">
        <div className="space-y-1">
          <p className="font-bold">{invoice.buyerName}</p>
          {invoice.buyerAddress && <p>{invoice.buyerAddress}</p>}
          {invoice.buyerEmail && <p className="break-all">{invoice.buyerEmail}</p>}
          {(invoice.vehicle || invoice.plate) && (
            <p className="pt-2">{[invoice.vehicle, invoice.plate].filter(Boolean).join(", ")}</p>
          )}
          {invoice.customerId && (
            <Link href={`/admin/clients/${invoice.customerId}`} className="link inline-block py-2">
              Fiche client
            </Link>
          )}
          </div>

      {!isCredit && !invoice.creditedById && (
        <div className="mt-8">
          <Collect id={id} paidBy={invoice.paidBy} paidOn={invoice.paidAt && formatDateTime(invoice.paidAt)} />
        </div>
      )}
      <p role="status" className={`mt-8 ${envoi === "echec" && !invoice.sentAt ? "font-bold text-action" : "text-dim"}`}>
        {invoice.sentAt
          ? `Envoyé${isCredit ? "" : "e"} par mail le ${formatDateTime(invoice.sentAt)}.`
          : invoice.handedAt
            ? `Remise en main propre le ${formatDateTime(invoice.handedAt)}.`
            : !mailReady
              ? `Pas de mail possible : la boîte de ${SITES[invoice.site].name} n'est pas encore reliée. Le PDF reste disponible.`
              : !invoice.buyerEmail
                ? "Ce client n'a pas laissé d'adresse e-mail. Donnez-lui le PDF imprimé."
                : envoi === "echec"
                  ? "Le mail n'est pas parti. Vous pouvez réessayer."
                  : "Pas encore envoyé par mail."}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <a
          href={`/admin/factures/${id}/pdf`}
          target="_blank"
          rel="noreferrer"
          className={canSend && !invoice.sentAt ? "btn btn-line" : "btn btn-action"}
        >
          Ouvrir le PDF
        </a>
        {canSend && (
          <ActionButton
            label={invoice.sentAt ? "Renvoyer" : "Envoyer par mail"}
            pendingLabel="Envoi en cours"
            className={invoice.sentAt ? "btn btn-line" : "btn btn-action"}
            action={resendInvoice.bind(null, id)}
          />
        )}
        {!isCredit && !invoice.sentAt && !invoice.handedAt && !invoice.creditedById && (
          <ActionButton
            label="Remise en main propre"
            pendingLabel="Enregistrement"
            className="btn btn-line"
            action={handInvoice.bind(null, id)}
          />
        )}
        {!isCredit && !invoice.creditedById && (
          <ConfirmButton
            label="Annuler par un avoir"
            title={`Annuler ${invoice.number} ?`}
            text="Un avoir du même montant sera créé, avec son propre numéro. Vous pourrez ensuite refaire une facture juste."
            action={cancelInvoice.bind(null, id)}
          />
        )}
      </div>
        </div>
      </div>
    </>
  );
}
