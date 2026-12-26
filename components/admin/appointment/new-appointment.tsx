import { AppointmentForm } from "@/components/admin/appointment-form";
import { readGarage } from "@/lib/admin/garage";
import { db } from "@/lib/db";
import { fromParisInput } from "@/lib/paris-time";
import { formatPhone } from "@/lib/validation";

export type NewAppointmentParams = { le?: string | string[]; client?: string | string[] };

export async function NewAppointment({ le, client }: NewAppointmentParams) {
  const [garage, customer] = await Promise.all([
    readGarage(),
    typeof client === "string"
      ? db.customer.findUnique({ where: { id: client }, select: { name: true, phone: true } })
      : null,
  ]);
  return (
    <>
      <h1 className="title title-lg mb-7 pr-12">Nouveau rendez-vous</h1>
      <AppointmentForm
        at={typeof le === "string" && fromParisInput(le) ? le : ""}
        garage={garage ?? "PROLUXE"}
        customer={customer && { name: customer.name, phone: formatPhone(customer.phone) }}
      />
    </>
  );
}
