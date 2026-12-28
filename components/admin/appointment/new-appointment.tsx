import { AppointmentForm } from "@/components/admin/appointment-form";
import { readGarage } from "@/lib/admin/garage";
import { db } from "@/lib/db";
import { fromParisInput, toParisInput } from "@/lib/paris-time";
import { formatPhone, siteSchema } from "@/lib/validation";

const QUARTER_MS = 15 * 60_000;

export type NewAppointmentParams = { le?: string | string[]; client?: string | string[]; garage?: string | string[] };

export async function NewAppointment({ le, client, garage: asked }: NewAppointmentParams) {
  const [garage, customer] = await Promise.all([
    readGarage(),
    typeof client === "string"
      ? db.customer.findUnique({ where: { id: client }, select: { name: true, phone: true, email: true } })
      : null,
  ]);
  // Rien de demandé : le prochain quart d'heure.
  const soon = toParisInput(new Date(Math.ceil(Date.now() / QUARTER_MS) * QUARTER_MS));
  return (
    <>
      <h1 className="title title-lg mb-7 pr-12">Ajouter une voiture</h1>
      <AppointmentForm
        at={typeof le === "string" && fromParisInput(le) ? le : soon}
        garage={siteSchema.safeParse(asked).data ?? garage ?? "PROLUXE"}
        customer={customer && { name: customer.name, phone: formatPhone(customer.phone), email: customer.email }}
      />
    </>
  );
}
