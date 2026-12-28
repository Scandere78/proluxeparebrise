"use client";

import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { withdraw } from "@/app/actions/tracking";
import { BotTrap, Field, FormError, TextField } from "@/components/site/form-parts";
import { useFormAction } from "@/components/site/use-form-action";

/** Deux temps imposés par la loi : la déclaration, puis « confirmer la rétractation ». */
export function WithdrawForm() {
  const { result, pending, formProps, errors, message } = useFormAction(withdraw);
  const known = useSearchParams().get("commande") ?? "";
  const [checking, setChecking] = useState(false);

  if (result.status === "sent") {
    return (
      <div role="status">
        <p className="title title-md">Votre rétractation est enregistrée</p>
        <p className="mt-3">L&apos;accusé de réception, daté, part à l&apos;adresse e-mail de la commande. L&apos;atelier vous rembourse sous quatorze jours.</p>
      </div>
    );
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (checking) {
      formProps.onSubmit(event);
      setChecking(false);
      return;
    }
    event.preventDefault();
    if (event.currentTarget.reportValidity()) setChecking(true);
  }

  return (
    <form ref={formProps.ref} onSubmit={onSubmit} onInput={() => setChecking(false)} className="relative grid gap-6 sm:grid-cols-2">
      <BotTrap />
      <TextField label="Nom et prénom" name="name" autoComplete="name" required maxLength={80} error={errors.name} className="sm:col-span-2" />
      <TextField
        label="Numéro de commande"
        name="number"
        inputMode="numeric"
        required
        defaultValue={/^\d{1,9}$/.test(known) ? known : ""}
        error={errors.number}
        hint="Il est dans votre mail de confirmation."
      />
      <TextField label="E-mail de la commande" name="email" type="email" autoComplete="email" required maxLength={160} error={errors.email} hint="L'accusé de réception part à cette adresse." />
      <Field label="Précision, si besoin" error={errors.message} className="sm:col-span-2">
        {(props) => <textarea {...props} name="message" rows={3} maxLength={1000} className="field" placeholder="Par exemple, seulement deux pneus sur quatre" />}
      </Field>
      <div className="space-y-4 sm:col-span-2">
        {checking && <p role="status">Vous renoncez à cette commande. L&apos;atelier vous rembourse sur la carte utilisée.</p>}
        <button type="submit" disabled={pending} className={`btn btn-big ${checking ? "btn-action" : "btn-line"}`}>
          {pending ? "Envoi en cours" : checking ? "Confirmer la rétractation" : "Renoncer à ma commande"}
        </button>
        <FormError message={message} />
      </div>
    </form>
  );
}
