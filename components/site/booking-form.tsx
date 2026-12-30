"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { requestAppointment } from "@/app/actions/public";
import { BotTrap, CheckField, Field, FormError, TextField } from "@/components/site/form-parts";
import { SlotPicker } from "@/components/site/slot-picker";
import { useFormAction } from "@/components/site/use-form-action";
import type { Site } from "@/lib/generated/prisma/enums";
import { SERVICE_MINUTES, SERVICES } from "@/lib/sites";
import type { OpenDay } from "@/lib/slots";

export function BookingForm({ site }: { site: Site }) {
  const { result, pending, formProps, errors, message } = useFormAction(requestAppointment);
  const query = useSearchParams();
  const wanted = query.get("prestation");
  const isParts = site === "PIECES";
  const services: readonly string[] = SERVICES[site];
  const [service, setService] = useState(wanted && services.includes(wanted) ? wanted : services[0]);
  const [agenda, setAgenda] = useState<{ service: string; days: OpenDay[] } | null>(null);
  const [callBack, setCallBack] = useState(false);
  const bookable = Object.hasOwn(SERVICE_MINUTES[site], service);
  const days = agenda?.service === service ? agenda.days : null;

  // Relu quand la prestation change, et après un refus : le créneau vient peut-être de partir.
  useEffect(() => {
    if (!bookable) return;
    const request = new AbortController();
    fetch(`/api/creneaux?${new URLSearchParams({ garage: site, prestation: service })}`, { signal: request.signal })
      .then((response) => (response.ok ? response.json() : { days: [] }))
      .then((data: { days: OpenDay[] }) => setAgenda({ service, days: data.days }))
      .catch((error: unknown) => {
        // Sans agenda, la demande part quand même : l'atelier rappelle.
        if (!(error instanceof DOMException && error.name === "AbortError")) setAgenda({ service, days: [] });
      });
    return () => request.abort();
  }, [site, service, bookable, result]);

  useEffect(() => {
    if (result.status === "sent" && result.goTo) window.location.assign(result.goTo);
  }, [result]);

  if (result.status === "sent") {
    return (
      <p role="status" className="title title-md">
        Votre demande est arrivée
      </p>
    );
  }

  const picking = bookable && !callBack && days?.length !== 0;

  return (
    <form {...formProps} className="relative grid gap-x-5 gap-y-6 sm:grid-cols-2">
      <BotTrap />
      <input type="hidden" name="site" value={site} />
      <input type="hidden" name="picking" value={picking ? "oui" : ""} />
      <Field label={isParts ? "Votre besoin" : "Prestation"} error={errors.service} className="sm:col-span-2">
        {(props) => (
          <select {...props} name="service" value={service} onChange={(event) => setService(event.target.value)} className="field">
            {services.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        )}
      </Field>

      {isParts && (
        <Field label="La pièce qu'il vous faut" hint="Son nom, le côté, ou la référence écrite sur l'ancienne" error={errors.message} className="sm:col-span-2">
          {(props) => <textarea {...props} name="message" rows={3} maxLength={1000} defaultValue={query.get("piece")?.slice(0, 200)} className="field" />}
        </Field>
      )}

      <div hidden={isParts} className="min-h-24 border-y border-line py-6 sm:col-span-2" aria-busy={picking && !days}>
        {picking ? (
          <>
            {days ? <SlotPicker key={service} days={days} error={errors.slot} /> : <p className="text-dim">On regarde l&apos;agenda de l&apos;atelier</p>}
            <button type="button" onClick={() => setCallBack(true)} className="link mt-5 min-h-11">
              Aucun horaire ne va, rappelez-moi
            </button>
          </>
        ) : (
          <>
            <p className="text-lg">
              {bookable
                ? days?.length === 0
                  ? "Pas de place à réserver en ligne pour l'instant. On vous rappelle pour trouver un horaire."
                  : "On vous rappelle pour trouver un horaire ensemble."
                : "Pour cette prestation, on vous rappelle d'abord avec un prix, puis on fixe l'horaire."}
            </p>
            {callBack && bookable && (
              <button type="button" onClick={() => setCallBack(false)} className="link mt-3 min-h-11">
                Revoir les horaires
              </button>
            )}
          </>
        )}
      </div>

      <TextField label="Nom" name="name" autoComplete="name" error={errors.name} />
      <TextField label="Téléphone" name="phone" type="tel" autoComplete="tel" error={errors.phone} />
      <TextField
        label="E-mail (facultatif)"
        name="email"
        type="email"
        autoComplete="email"
        hint={isParts ? "Pour suivre votre demande" : "Pour la confirmation et le rappel de la veille"}
        error={errors.email}
      />
      <TextField
        label="Immatriculation (facultatif)"
        name="plate"
        placeholder="AB-123-CD"
        autoComplete="off"
        hint={site === "PROLUXE" ? "Elle permet de préparer le bon vitrage" : isParts ? "Elle nous dit quelle pièce va sur votre voiture" : undefined}
        error={errors.plate}
      />
      {site === "PROLUXE" && (
        <TextField label="Assurance (facultatif)" name="insurer" autoComplete="off" error={errors.insurer} className="sm:col-span-2" />
      )}
      {!isParts && (
        <Field label="Précisions (facultatif)" error={errors.message} className="sm:col-span-2">
          {(props) => <textarea {...props} name="message" rows={3} maxLength={1000} className="field" />}
        </Field>
      )}
      <div className="sm:col-span-2">
        {site === "PROLUXE" && <CheckField name="loanWanted">J&apos;aurai besoin d&apos;une voiture de prêt, si elle est libre</CheckField>}
        <CheckField name="byWriting">Écrivez-moi par e-mail plutôt que de m&apos;appeler</CheckField>
      </div>
      <div className="grid gap-3 sm:col-span-2">
        <FormError message={message} />
        <button type="submit" disabled={pending} className="btn btn-action btn-big justify-self-start">
          {pending ? "Envoi en cours" : picking ? "Réserver cet horaire" : isParts ? "Envoyer ma demande" : "Demander un rappel"}
        </button>
        <p className="text-sm text-dim">
          Vos coordonnées servent uniquement à {isParts ? "cette demande" : "ce rendez-vous"}.{" "}
          <Link href="/confidentialite" className="underline">
            En savoir plus
          </Link>
        </p>
      </div>
    </form>
  );
}
