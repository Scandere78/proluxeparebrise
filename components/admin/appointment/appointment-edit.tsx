import { updateAppointment } from "@/app/actions/admin";
import { AdminForm, AdminInput, AdminTextarea, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { DurationSelect } from "@/components/admin/appointment-form";
import type { Appointment } from "@/lib/generated/prisma/client";
import { toParisInput } from "@/lib/paris-time";

export function AppointmentEdit({ appointment: a, billed }: { appointment: Appointment; billed: boolean }) {
  const open = a.status === "NOUVEAU" || a.status === "CONFIRME";
  return (
    <AdminForm action={updateAppointment} className="space-y-4">
      <input type="hidden" name="id" value={a.id} />
      <input type="hidden" name="seenStatus" value={a.status} />
      <input type="hidden" name="seenAt" value={a.updatedAt.toISOString()} />
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminInput
          label="Jour et heure"
          name="scheduledAt"
          type="datetime-local"
          defaultValue={a.scheduledAt ? toParisInput(a.scheduledAt) : ""}
        />
        <DurationSelect value={a.durationMin} />
        <AdminInput label="Voiture" name="vehicle" placeholder="Clio 4 grise" defaultValue={a.vehicle} />
        <AdminInput label="Immatriculation" name="plate" placeholder="AB-123-CD" defaultValue={a.plate} />
      </div>
      <AdminTextarea label="Note de l'atelier" name="adminNote" rows={2} maxLength={1000} defaultValue={a.adminNote} />
      <div className="flex flex-wrap items-center gap-3">
        {a.status === "NOUVEAU" && (
          <SubmitButton name="status" value="CONFIRME">
            Confirmer
          </SubmitButton>
        )}
        <SubmitButton className="btn btn-line">Enregistrer</SubmitButton>
        {a.status === "CONFIRME" && (
          <SubmitButton name="status" value="TERMINE" className="btn btn-line">
            Terminer sans facture
          </SubmitButton>
        )}
        {!billed && (
          <SubmitButton name="status" value={open ? "ANNULE" : "NOUVEAU"} className="min-h-12 px-2 font-semibold underline">
            {open ? "Annuler le rendez-vous" : "Rouvrir"}
          </SubmitButton>
        )}
      </div>
      <FormStatus />
    </AdminForm>
  );
}
