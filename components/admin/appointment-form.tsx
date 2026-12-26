"use client";

import { useId, useState } from "react";
import { createAppointment } from "@/app/actions/admin";
import { AdminForm, AdminInput, AdminSelect, AdminTextarea, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import type { Site } from "@/lib/generated/prisma/enums";
import { SERVICES, SITES } from "@/lib/sites";

type Client = { name: string; phone: string } | null;

export function AppointmentForm({ at, garage, customer }: { at: string; garage: Site; customer: Client }) {
  const [site, setSite] = useState<Site>(garage);
  const listId = useId();
  return (
    <AdminForm action={createAppointment} className="grid gap-6 sm:grid-cols-2">
      <AdminInput label="Jour et heure" name="scheduledAt" type="datetime-local" defaultValue={at} />
      <DurationSelect />
      <AdminSelect label="Garage" name="site" value={site} onChange={(event) => setSite(event.target.value as Site)}>
        {(["PROLUXE", "CENTRALE"] as const).map((key) => (
          <option key={key} value={key}>
            {SITES[key].name}
          </option>
        ))}
      </AdminSelect>
      <AdminInput label="Travail à faire" name="service" list={listId} autoComplete="off" />
      <datalist id={listId}>
        {SERVICES[site].map((service) => (
          <option key={service} value={service} />
        ))}
      </datalist>
      <AdminInput label="Voiture" name="vehicle" placeholder="Clio 4 grise" />
      <AdminInput label="Immatriculation" name="plate" placeholder="AB-123-CD" autoComplete="off" />
      <AdminInput label="Nom du client" name="name" defaultValue={customer?.name} />
      <AdminInput
        label="Téléphone"
        name="phone"
        type="tel"
        defaultValue={customer?.phone}
        hint="S'il est déjà venu, sa fiche est retrouvée."
      />
      <AdminTextarea label="Note" name="adminNote" rows={3} maxLength={1000} className="sm:col-span-2" />
      <div className="flex flex-wrap items-center gap-5 sm:col-span-2">
        <SubmitButton>Mettre au calendrier</SubmitButton>
        <FormStatus />
      </div>
    </AdminForm>
  );
}

const DURATIONS = [
  [30, "30 minutes"],
  [60, "1 heure"],
  [90, "1 heure 30"],
  [120, "2 heures"],
  [180, "3 heures"],
  [240, "Une demi-journée"],
  [480, "La journée"],
] as const;

export function DurationSelect({ value = 60 }: { value?: number }) {
  const known = DURATIONS.some(([minutes]) => minutes === value);
  return (
    <AdminSelect label="Durée" name="durationMin" defaultValue={value}>
      {!known && <option value={value}>{value} minutes</option>}
      {DURATIONS.map(([minutes, label]) => (
        <option key={minutes} value={minutes}>
          {label}
        </option>
      ))}
    </AdminSelect>
  );
}
