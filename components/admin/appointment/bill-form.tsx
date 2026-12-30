"use client";

import { billAppointment } from "@/app/actions/admin-invoices";
import { AdminForm, AdminInput, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { IdentityCheck } from "@/components/admin/identity-check";
import { InvoiceLines, type PriceBook } from "@/components/admin/invoice-lines";
import type { Site } from "@/lib/generated/prisma/enums";

type Props = {
  /** Donné par la page : deux envois du même formulaire font une seule facture. */
  id: string;
  appointmentId: string;
  service: string;
  email: string;
  done: boolean;
  mailReady: boolean;
  book: PriceBook;
  /** Première facture de ce garage : son identité attend un accord. */
  confirmSite: Site | null;
};

/** De la voiture finie à la facture envoyée, sans quitter la fiche. */
export function BillForm({ id, appointmentId, service, email, done, mailReady, book, confirmSite }: Props) {
  return (
    <AdminForm action={billAppointment} className="space-y-5">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <InvoiceLines first={[{ label: service, quantity: "1", price: "" }]} book={book} />
      <AdminInput
        label="E-mail du client"
        name="buyerEmail"
        type="email"
        defaultValue={email}
        hint={mailReady ? "Vide, la facture se crée sans partir." : "La boîte mail n'est pas reliée : la facture se crée sans partir."}
      />
      {confirmSite && <IdentityCheck site={confirmSite} />}
      <SubmitButton className="btn btn-action min-h-14 w-full text-[1.0625rem]">
        {done ? "Créer la facture" : "Terminer et facturer"}
      </SubmitButton>
      <FormStatus />
    </AdminForm>
  );
}
