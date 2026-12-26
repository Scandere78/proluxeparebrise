"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import type { FormResult } from "@/app/actions/public";

/**
 * Envoi par onSubmit plutôt que par `action` : React 19 viderait les champs après
 * l'appel, et le visiteur retaperait tout à la moindre erreur.
 */
export function useFormAction(action: (previous: FormResult, form: FormData) => Promise<FormResult>) {
  const [result, send, pending] = useActionState(
    async (previous: FormResult, form: FormData): Promise<FormResult> => {
      try {
        return await action(previous, form);
      } catch (error) {
        unstable_rethrow(error);
        // La demande a pu arriver sans que la réponse revienne : on évite un second envoi à l'aveugle.
        return {
          status: "error",
          message: "La connexion a coupé. Votre demande est peut-être arrivée : appelez l'atelier avant de la renvoyer.",
        };
      }
    },
    { status: "idle" },
  );
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (result.status === "error") {
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [result]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => send(data));
  }

  return {
    result,
    pending,
    formProps: { ref: form, onSubmit, noValidate: true },
    errors: result.status === "error" ? (result.errors ?? {}) : {},
    message: result.status === "error" ? result.message : undefined,
  };
}
