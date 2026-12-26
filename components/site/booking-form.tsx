"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { requestAppointment } from "@/app/actions/public";
import { BotTrap, Field, FormError, TextField } from "@/components/site/form-parts";
import { useFormAction } from "@/components/site/use-form-action";
import type { Site } from "@/lib/generated/prisma/enums";
import { SERVICES } from "@/lib/sites";

export function BookingForm({ site }: { site: Site }) {
  const { result, pending, formProps, errors, message } = useFormAction(requestAppointment);
  const wanted = useSearchParams().get("prestation");
  const services: readonly string[] = SERVICES[site];

  if (result.status === "sent") {
    return (
      <div role="status" className="border-l-4 border-action pl-6">
        <p className="title title-md">Votre demande est arrivée</p>
        <p className="mt-2 text-lg text-dim">L&apos;atelier vous rappelle pour fixer l&apos;heure.</p>
      </div>
    );
  }

  return (
    <form {...formProps} className="relative grid gap-5 sm:grid-cols-2">
      <BotTrap />
      <input type="hidden" name="site" value={site} />
      <Field label="Prestation" error={errors.service} className="sm:col-span-2">
        {(props) => (
          <select
            {...props}
            name="service"
            defaultValue={wanted && services.includes(wanted) ? wanted : services[0]}
            className="field"
          >
            {services.map((service) => (
              <option key={service}>{service}</option>
            ))}
          </select>
        )}
      </Field>
      <TextField label="Nom" name="name" autoComplete="name" error={errors.name} />
      <TextField label="Téléphone" name="phone" type="tel" autoComplete="tel" error={errors.phone} />
      <TextField label="E-mail (facultatif)" name="email" type="email" autoComplete="email" error={errors.email} />
      <TextField
        label="Immatriculation (facultatif)"
        name="plate"
        placeholder="AB-123-CD"
        autoComplete="off"
        error={errors.plate}
      />
      {site === "PROLUXE" && (
        <TextField label="Assurance (facultatif)" name="insurer" autoComplete="off" error={errors.insurer} />
      )}
      <TextField label="Jour souhaité (facultatif)" name="preferredDate" type="date" error={errors.preferredDate} />
      <Field label="Précisions (facultatif)" error={errors.message} className="sm:col-span-2">
        {(props) => <textarea {...props} name="message" rows={4} maxLength={1000} className="field" />}
      </Field>
      <div className="grid gap-3 sm:col-span-2">
        <FormError message={message} />
        <button type="submit" disabled={pending} className="btn btn-action min-h-14 justify-self-start px-8 text-lg">
          {pending ? "Envoi en cours" : "Demander un rendez-vous"}
        </button>
        <p className="text-sm text-dim">
          Vos coordonnées servent uniquement à traiter cette demande.{" "}
          <Link href="/confidentialite" className="underline">
            En savoir plus
          </Link>
        </p>
      </div>
    </form>
  );
}
