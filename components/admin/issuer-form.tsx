import { saveIssuer } from "@/app/actions/admin-invoices";
import { AdminForm, AdminInput, AdminTextarea, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import type { Issuer } from "@/lib/generated/prisma/client";
import type { Site } from "@/lib/generated/prisma/enums";
import { vatNumberOf } from "@/lib/siren";
import { SITES } from "@/lib/sites";

export function IssuerForm({ site, issuer }: { site: Site; issuer: Issuer | null }) {
  const siren = SITES[site].siren.replace(/\s/g, "");
  return (
    <AdminForm action={saveIssuer} className="grid gap-6 sm:grid-cols-2">
      <input type="hidden" name="site" value={site} />
      <AdminInput label="Raison sociale" name="legalName" defaultValue={issuer?.legalName ?? SITES[site].legalName} />
      <AdminInput label="Forme juridique" name="legalForm" placeholder="SASU" defaultValue={issuer?.legalForm} />
      <AdminInput label="Capital" name="capital" placeholder="5 000 €" defaultValue={issuer?.capital} />
      <AdminInput label="SIREN" name="siren" inputMode="numeric" defaultValue={issuer?.siren ?? siren} />
      <AdminInput label="SIRET" name="siret" inputMode="numeric" defaultValue={issuer?.siret} />
      <AdminInput label="Code APE" name="ape" placeholder="4531Z" defaultValue={issuer?.ape} />
      <AdminInput label="Immatriculation au registre" name="rcs" placeholder="RCS Versailles" defaultValue={issuer?.rcs} />
      <AdminInput label="Numéro de TVA" name="vatNumber" defaultValue={issuer?.vatNumber ?? vatNumberOf(siren)} />
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-bold sm:col-span-2">
        <input
          type="checkbox"
          name="vatExempt"
          defaultChecked={issuer?.vatExempt}
          className="size-5"
        />
        Le garage ne facture pas la TVA (franchise en base)
      </label>
      <AdminInput label="Adresse du siège" name="headOffice" defaultValue={issuer?.headOffice} className="sm:col-span-2" />
      <AdminInput label="Téléphone sur les factures" name="phone" defaultValue={issuer?.phone} />
      <AdminInput label="E-mail sur les factures" name="email" type="email" defaultValue={issuer?.email} />
      <AdminInput
        label="Assurance professionnelle"
        name="insurance"
        defaultValue={issuer?.insurance}
        hint="Assureur, contrat et zone couverte. Demandé pour une activité artisanale."
        className="sm:col-span-2"
      />
      <AdminInput
        label="Conditions de paiement"
        name="paymentTerms"
        defaultValue={issuer?.paymentTerms ?? "Paiement comptant à la remise du véhicule ou des pièces"}
        className="sm:col-span-2"
      />
      <AdminTextarea
        label="Texte important, sous les lignes"
        name="invoiceNote"
        rows={4}
        defaultValue={issuer?.invoiceNote}
        className="sm:col-span-2"
      />
      <div className="flex flex-wrap items-center gap-5 sm:col-span-2">
        <SubmitButton>Enregistrer pour les factures</SubmitButton>
        <FormStatus />
      </div>
    </AdminForm>
  );
}
