"use client";

import { useId, useState } from "react";
import { createAppointment } from "@/app/actions/admin";
import { AdminForm, AdminInput, AdminSelect, AdminTextarea, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { clock } from "@/lib/admin/calendar";
import { SITE_LABEL } from "@/lib/admin/labels";
import type { Site } from "@/lib/generated/prisma/enums";
import { fromParisInput } from "@/lib/paris-time";
import { SERVICES, SITE_KEYS } from "@/lib/sites";

type Client = { name: string; phone: string; email: string } | null;

export function AppointmentForm({ at, garage, customer }: { at: string; garage: Site; customer: Client }) {
  const [site, setSite] = useState<Site>(garage);
  const [start, setStart] = useState(at);
  const [minutes, setMinutes] = useState(60);
  const listId = useId();
  const begin = fromParisInput(start);
  return (
    <AdminForm action={createAppointment} className="grid gap-6 sm:grid-cols-2">
      <Choice legend="Où" name="site" value={site} onPick={(value) => setSite(value as Site)} options={SITE_KEYS.map((key) => [key, SITE_LABEL[key]])} />
      <AdminInput label="Immatriculation" name="plate" placeholder="AB-123-CD" autoComplete="off" autoCapitalize="characters" />
      <AdminInput label="Voiture" name="vehicle" placeholder="Clio 4 grise" autoComplete="off" />
      <AdminInput label="Travail à faire" name="service" list={listId} autoComplete="off" className="sm:col-span-2" />
      <datalist id={listId}>
        {SERVICES[site].map((service) => (
          <option key={service} value={service} />
        ))}
      </datalist>
      <Choice
        legend="Combien de temps"
        name="durationMin"
        value={String(minutes)}
        onPick={(value) => setMinutes(Number(value))}
        options={DURATIONS.map(([value, , short]) => [String(value), short])}
      />
      <AdminInput
        label="Jour et heure"
        name="scheduledAt"
        type="datetime-local"
        value={start}
        onChange={(event) => setStart(event.target.value)}
        hint={begin ? `Finie vers ${clock(new Date(begin.getTime() + minutes * 60_000))}` : undefined}
        className="sm:col-span-2"
      />
      <AdminInput label="Nom du client" name="name" defaultValue={customer?.name} autoComplete="off" />
      <AdminInput label="Téléphone" name="phone" type="tel" defaultValue={customer?.phone} autoComplete="off" />
      <AdminInput
        label="E-mail"
        name="email"
        type="email"
        defaultValue={customer?.email}
        autoComplete="off"
        hint="La facture partira à cette adresse."
        className="sm:col-span-2"
      />
      <AdminTextarea label="Note" name="adminNote" rows={2} maxLength={1000} className="sm:col-span-2" />
      <div className="grid gap-3 sm:col-span-2">
        <SubmitButton className="btn btn-action min-h-14">Mettre au planning</SubmitButton>
        <SubmitButton name="start" value="oui" className="btn btn-line min-h-14">
          La voiture est là, commencer maintenant
        </SubmitButton>
        <FormStatus />
      </div>
    </AdminForm>
  );
}

type ChoiceProps = { legend: string; name: string; value: string; options: readonly (readonly [string, string])[]; onPick: (value: string) => void };

/** Peu de réponses possibles : toutes visibles, une touche suffit. */
function Choice({ legend, name, value, options, onPick }: ChoiceProps) {
  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-1.5 font-bold">{legend}</legend>
      <div className="choice">
        {options.map(([key, label]) => (
          <label key={key}>
            <input type="radio" name={name} value={key} checked={value === key} onChange={() => onPick(key)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const DURATIONS = [
  [30, "30 minutes", "30 min"],
  [60, "1 heure", "1 h"],
  [90, "1 heure 30", "1 h 30"],
  [120, "2 heures", "2 h"],
  [180, "3 heures", "3 h"],
  [240, "Une demi-journée", "Demi-journée"],
  [480, "La journée", "Journée"],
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
