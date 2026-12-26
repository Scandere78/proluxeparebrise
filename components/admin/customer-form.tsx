import { saveCustomer } from "@/app/actions/admin";
import { AdminForm, AdminInput, AdminTextarea, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import type { Customer } from "@/lib/generated/prisma/client";
import { formatPhone } from "@/lib/validation";

export function CustomerForm({ customer }: { customer?: Customer }) {
  return (
    <AdminForm action={saveCustomer} className="grid gap-6 sm:grid-cols-2">
      {customer && <input type="hidden" name="id" value={customer.id} />}
      <AdminInput label="Nom" name="name" defaultValue={customer?.name} />
      <AdminInput label="Téléphone" name="phone" type="tel" defaultValue={customer && formatPhone(customer.phone)} />
      <AdminInput label="E-mail" name="email" type="email" defaultValue={customer?.email} hint="Pour lui envoyer ses factures." />
      <AdminInput label="Adresse" name="address" defaultValue={customer?.address} />
      <AdminInput label="Société (facultatif)" name="company" defaultValue={customer?.company} />
      <AdminInput label="SIREN (facultatif)" name="siren" inputMode="numeric" defaultValue={customer?.siren} />
      <AdminTextarea label="Note" name="note" rows={3} maxLength={1000} defaultValue={customer?.note} className="sm:col-span-2" />
      <div className="flex flex-wrap items-center gap-5 sm:col-span-2">
        <SubmitButton>{customer ? "Enregistrer" : "Créer la fiche"}</SubmitButton>
        <FormStatus />
      </div>
    </AdminForm>
  );
}
