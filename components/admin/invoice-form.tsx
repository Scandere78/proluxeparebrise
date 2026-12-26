"use client";

import { useState, type FormEvent } from "react";
import { submitInvoice } from "@/app/actions/admin-invoices";
import { AdminForm, AdminInput, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { InvoiceLines, type DraftLine, type PriceBook } from "@/components/admin/invoice-lines";
import { InvoiceSheet } from "@/components/admin/invoice-sheet";
import type { Site } from "@/lib/generated/prisma/enums";
import type { InvoiceLine } from "@/lib/invoice-math";
import type { IssuerData } from "@/lib/invoice-schemas";

export type InvoiceDefaults = {
  id: string;
  site: Site;
  customerId: string;
  orderId: string;
  buyerName: string;
  buyerAddress: string;
  buyerEmail: string;
  buyerSiren: string;
  vehicle: string;
  plate: string;
  serviceDate: string;
  lines: DraftLine[];
};

type Props = { defaults: InvoiceDefaults; seller: IssuerData; book: PriceBook; today: string };

/** « 2026-12-26 » à midi : le jour reste le même dans tous les fuseaux. */
const noon = (day: string) => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00Z`) : null);

export function InvoiceForm({ defaults, seller, book, today }: Props) {
  // Gardé d'un envoi à l'autre : recommencer après une coupure ne crée pas une seconde facture.
  const [id] = useState(defaults.id);

  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [typed, setTyped] = useState({
    name: defaults.buyerName,
    address: defaults.buyerAddress,
    siren: defaults.buyerSiren,
    vehicle: defaults.vehicle,
    plate: defaults.plate,
    serviceDate: defaults.serviceDate,
  });

  /** Recopie la saisie sur l'aperçu ; les champs restent seuls maîtres de leur valeur. */
  function preview(event: FormEvent<HTMLDivElement>) {
    const form = event.currentTarget.closest("form");
    if (!form) return;
    const data = new FormData(form);
    const read = (name: string) => String(data.get(name) ?? "").trim();
    setTyped({
      name: read("buyerName"),
      address: read("buyerAddress"),
      siren: read("buyerSiren"),
      vehicle: read("vehicle"),
      plate: read("plate").toUpperCase(),
      serviceDate: read("serviceDate"),
    });
  }

  return (
    <AdminForm action={submitInvoice} className="grid items-start gap-12 xl:grid-cols-[minmax(0,1fr)_27rem] xl:gap-14">
      <div onInput={preview} className="space-y-12">
      <input type="hidden" name="id" value={id} />
      {(["site", "customerId", "orderId"] as const).map((name) => (
        <input key={name} type="hidden" name={name} value={defaults[name]} />
      ))}

      <section>
        <h2 className="title title-md mb-4">Ce qui est facturé</h2>
        <InvoiceLines first={defaults.lines} book={book} onChange={setLines} />
      </section>

      <section>
        <h2 className="title title-md mb-4">Le client et la voiture</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          <AdminInput label="Nom ou société" name="buyerName" defaultValue={defaults.buyerName} />
          <AdminInput
            label="E-mail"
            name="buyerEmail"
            type="email"
            defaultValue={defaults.buyerEmail}
            hint="La facture part à cette adresse."
          />
          <AdminInput
            label="Adresse"
            name="buyerAddress"
            defaultValue={defaults.buyerAddress}
            hint="Obligatoire sur la facture, sauf si un particulier refuse de la donner."
            className="sm:col-span-2"
          />
          <AdminInput label="Voiture" name="vehicle" defaultValue={defaults.vehicle} />
          <AdminInput label="Immatriculation" name="plate" defaultValue={defaults.plate} />
          <AdminInput label="Date du travail ou de la vente" name="serviceDate" type="date" defaultValue={defaults.serviceDate} />
          <AdminInput
            label="SIREN, pour une entreprise"
            name="buyerSiren"
            inputMode="numeric"
            defaultValue={defaults.buyerSiren}
            hint="Dès le 1er septembre 2027, une facture entre entreprises devra passer par une plateforme agréée."
          />
        </div>
      </section>

      </div>

      <div className="xl:sticky xl:top-8">
        <InvoiceSheet
          site={defaults.site}
          issuedAt={noon(today)!}
          serviceDate={noon(typed.serviceDate)}
          seller={seller}
          buyer={typed}
          lines={lines}
        />
        <div className="mt-5 grid gap-2.5">
          <SubmitButton name="send" value="oui">
            Créer et envoyer par mail
          </SubmitButton>
          <SubmitButton className="btn btn-line" name="send" value="non">
            Créer sans envoyer
          </SubmitButton>
          <FormStatus />
          <p className="text-sm text-dim">
            Une facture créée ne se modifie plus. En cas d&apos;erreur, un avoir l&apos;annule.
          </p>
        </div>
      </div>
    </AdminForm>
  );
}
