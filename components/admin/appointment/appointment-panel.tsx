import { randomUUID } from "node:crypto";
import { Mail, Phone } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resendInvoice } from "@/app/actions/admin-invoices";
import { confirmRequest } from "@/app/actions/admin-shop";
import { ActionButton } from "@/components/admin/action-button";
import { CarSteps } from "@/components/admin/appointment/car-steps";
import { AppointmentEdit } from "@/components/admin/appointment/appointment-edit";
import { BillForm } from "@/components/admin/appointment/bill-form";
import { CustomerMessages } from "@/components/admin/appointment/customer-messages";
import { LoanPicker } from "@/components/admin/appointment/loan-picker";
import { Collect } from "@/components/admin/collect";
import { GivenContact } from "@/components/admin/list-parts";
import { GarageDot, Plate } from "@/components/admin/plate";
import { QuickButton } from "@/components/admin/quick-button";
import { PhotoUpload } from "@/components/tracking/photo-upload";
import { clock } from "@/lib/admin/calendar";
import { readPriceBook } from "@/lib/admin/price-book";
import { APPOINTMENT_STATUS } from "@/lib/admin/labels";
import { stageLabel, stageOf } from "@/lib/admin/stages";
import { newContact } from "@/lib/contact";
import { db } from "@/lib/db";
import { formatDateTime, formatDay, formatEuros, telHref } from "@/lib/format";
import { isMailReady } from "@/lib/mail";
import { formatPhone } from "@/lib/validation";

/** La fiche d'une voiture : la même dans le panneau latéral et à son adresse. */
export async function AppointmentPanel({ id }: { id: string }) {
  const a = await db.appointment.findUnique({
    where: { id },
    include: {
      customer: true,
      invoices: {
        where: { kind: "FACTURE", creditedById: null },
        select: { id: true, number: true, totalCents: true, sentAt: true, handedAt: true, buyerEmail: true, paidAt: true, paidBy: true },
      },
      photos: { select: { id: true, byGarage: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!a) notFound();
  const loanCars = await db.loanCar.findMany({ where: { site: a.site }, orderBy: { createdAt: "asc" } });
  const invoice = a.invoices[0];
  const billable = !invoice && (a.status === "CONFIRME" || a.status === "TERMINE");
  const [issuer, book] = billable
    ? await Promise.all([db.issuer.count({ where: { site: a.site } }), readPriceBook(a.site)])
    : [0, []];
  const { customer } = a;
  const stage = stageOf(a);
  const contact = "flex min-h-11 items-center gap-3 font-semibold underline-offset-4 hover:underline";

  return (
    <>
      <h1 className="title pr-12 text-[2rem]">{a.vehicle || customer.name}</h1>
      <p className="mt-2 flex items-center gap-2.5 text-dim">
        <GarageDot site={a.site} />
        {a.service}
      </p>
      {a.plate && <Plate value={a.plate} className="mt-6 text-[2rem]" />}

      <div className="mt-6 flex items-baseline justify-between gap-4 border-b border-line pb-4">
        <span className="text-lg font-semibold">
          {a.scheduledAt
            ? formatDateTime(a.scheduledAt)
            : a.preferredDate
              ? `Voudrait le ${formatDay(a.preferredDate)}`
              : "Pas encore de date"}
        </span>
        <span className="text-dim">{stage ? stageLabel(stage) : a.pickedUpAt ? "Rendue" : APPOINTMENT_STATUS[a.status]}</span>
      </div>

      {stage && stage !== "call" && stage !== "bill" && (
        <CarSteps id={a.id} stage={stage} durationMin={a.durationMin} startedAt={a.startedAt && clock(a.startedAt)} />
      )}

      <div className="py-3">
        <Link href={`/admin/clients/${a.customerId}`} className="block py-2 text-lg font-semibold underline-offset-4 hover:underline">
          {customer.name}
        </Link>
        <a href={telHref(customer.phone)} className={contact}>
          <Phone aria-hidden className="size-[18px] text-dim" />
          {formatPhone(customer.phone)}
        </a>
        {customer.email && (
          <a href={`mailto:${customer.email}`} className={`${contact} break-all`}>
            <Mail aria-hidden className="size-[18px] shrink-0 text-dim" />
            {customer.email}
          </a>
        )}
        <GivenContact values={newContact(a)} />
        {a.insurer && <p className="py-1">Assurance : {a.insurer}</p>}
        {a.byWriting && <p className="py-1 font-semibold">Préfère qu&apos;on lui écrive</p>}
        {loanCars.length > 0 ? (
          <LoanPicker id={a.id} cars={loanCars.map(({ id, name, plate }) => ({ id, name, plate }))} lent={a.loanCarId} wanted={a.loanWanted} />
        ) : (
          a.loanWanted && <p className="py-1 font-semibold">Demande une voiture de prêt</p>
        )}
        {a.message && <p className="mt-2 whitespace-pre-line rounded bg-mist p-4">{a.message}</p>}
        {a.adminNote && <p className="mt-2 whitespace-pre-line text-dim">{a.adminNote}</p>}
      </div>

      {a.status === "NOUVEAU" && a.scheduledAt && a.scheduledAt > new Date() && (
        <QuickButton className="btn btn-action mb-4 min-h-14 w-full" action={confirmRequest.bind(null, a.id)}>
          Confirmer cet horaire
        </QuickButton>
      )}
      <CustomerMessages appointment={a} phone={customer.phone} email={a.contactEmail || customer.email} />

      <section aria-label="Photos" className="border-t border-line py-4">
        {a.photos.length > 0 && (
          <ul className="mb-3 grid grid-cols-3 gap-2">
            {a.photos.map(({ id: photo, byGarage }) => (
              <li key={photo}>
                <a href={`/admin/photos/${photo}`} target="_blank" rel="noreferrer">
                  {/* Photo privée : elle ne passe pas par l'optimiseur, qui la garderait en cache public. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/admin/photos/${photo}`} alt={byGarage ? "Photo de l'atelier" : "Photo du client"} className="aspect-square w-full rounded object-cover" />
                </a>
                <span className="text-sm text-dim">{byGarage ? "Atelier" : "Client"}</span>
              </li>
            ))}
          </ul>
        )}
        <PhotoUpload to={`/admin/photos/${a.id}`} label="Photo de la voiture" />
      </section>

      {invoice && (
        <section className="mt-3 rounded-tile bg-mist p-5">
          <div className="flex items-baseline justify-between gap-4">
            <Link href={`/admin/factures/${invoice.id}`} className="link">
              {invoice.number}
            </Link>
            <span className="text-2xl font-bold tabular-nums tracking-tight">{formatEuros(invoice.totalCents)}</span>
          </div>
          <p className="mt-2 text-dim">
            {invoice.sentAt
              ? `Envoyée le ${formatDateTime(invoice.sentAt)}`
              : invoice.handedAt
                ? `Remise en main propre le ${formatDateTime(invoice.handedAt)}`
                : !invoice.buyerEmail
                  ? "Créée. Ce client n'a pas donné d'e-mail."
                  : isMailReady(a.site)
                    ? "Créée, pas encore envoyée."
                    : "Créée. La boîte mail n'est pas encore reliée."}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a href={`/admin/factures/${invoice.id}/pdf`} target="_blank" rel="noreferrer" className="btn btn-white">
              Ouvrir le PDF
            </a>
            {!invoice.sentAt && invoice.buyerEmail && isMailReady(a.site) && (
              <ActionButton label="Envoyer" pendingLabel="Envoi" action={resendInvoice.bind(null, invoice.id)} />
            )}
          </div>
          <div className="mt-5">
            <Collect id={invoice.id} paidBy={invoice.paidBy} paidOn={invoice.paidAt && formatDateTime(invoice.paidAt)} />
          </div>
        </section>
      )}

      {billable &&
        (issuer ? (
          <section className="mt-3">
            <h2 className="title title-md mb-4">Facture</h2>
            <BillForm
              key={a.id}
              id={randomUUID()}
              appointmentId={a.id}
              service={a.service}
              email={a.contactEmail || customer.email}
              done={a.status === "TERMINE"}
              mailReady={isMailReady(a.site)}
              book={book}
            />
          </section>
        ) : (
          <p className="mt-3 rounded-tile bg-mist p-5">
            Pour facturer, il faut une fois le nom légal et le SIREN du garage.{" "}
            <Link href={`/admin/reglages?site=${a.site}#factures`} className="link">
              Les remplir
            </Link>
          </p>
        ))}

      {stage === "bill" && <CarSteps id={a.id} stage={stage} durationMin={a.durationMin} startedAt={null} />}

      {a.status === "NOUVEAU" ? (
        <section className="mt-4">
          <AppointmentEdit appointment={a} billed={Boolean(invoice)} />
        </section>
      ) : (
        <details className="mt-6 border-t border-line pt-2">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold text-dim hover:text-ink">
            Modifier le rendez-vous
          </summary>
          <div className="pt-3">
            <AppointmentEdit appointment={a} billed={Boolean(invoice)} />
          </div>
        </details>
      )}
    </>
  );
}
