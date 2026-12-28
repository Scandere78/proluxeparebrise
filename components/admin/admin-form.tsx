"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import type { AdminResult } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";
import { Field, TextField } from "@/components/site/form-parts";

const FormState = createContext<{ pending: boolean; result: AdminResult | null }>({ pending: false, result: null });

type Props = { action: (form: FormData) => Promise<AdminResult>; className?: string; children: ReactNode };

/** Formulaire du back-office : garde la saisie, bloque le double envoi, dit ce qui s'est passé. */
export function AdminForm({ action, className, children }: Props) {
  const [result, setResult] = useState<AdminResult | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const announce = useAnnounce();
  const mounted = useRef(true);
  const last = useRef<{ result: AdminResult; at: number } | null>(null);

  // La ligne traitée peut sortir de la liste au même instant : son message ne doit pas partir avec elle.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (last.current && Date.now() - last.current.at < 2000) announce(last.current.result);
    };
  }, [announce]);

  /** Entrée déclencherait le premier bouton, même « Créer et envoyer » : avec plusieurs actions, on la choisit. */
  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
    if (event.currentTarget.querySelectorAll('button[type="submit"]').length > 1) event.preventDefault();
  }

  /** Le champ repris n'est plus en faute : son message part dès la première lettre. */
  function onInput(event: FormEvent<HTMLFormElement>) {
    const { name } = event.target as HTMLInputElement;
    if (!result?.errors?.[name]) return;
    const errors = { ...result.errors };
    delete errors[name];
    setResult({ ...result, errors, message: Object.keys(errors).length ? result.message : "" });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    setResult(null);
    announce(null);
    last.current = null;
    startTransition(async () => {
      const next = await attempt(() => action(data));
      if (!mounted.current) return next && announce(next);
      if (next) last.current = { result: next, at: Date.now() };
      setResult(next);
      if (!next?.ok) requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    });
  }

  return (
    <FormState.Provider value={{ pending, result }}>
      <form ref={form} onSubmit={onSubmit} onInput={onInput} onKeyDown={onKeyDown} noValidate className={className}>
        {children}
      </form>
    </FormState.Provider>
  );
}

export function FormStatus() {
  const { result, pending } = useContext(FormState);
  return (
    <>
      <p role="status" className={`min-h-6 font-bold ${result && !result.ok ? "text-action" : "text-dim"}`}>
        {pending ? "Enregistrement" : result?.message}
      </p>
      {result?.choices?.map(({ value, label }) => (
        <SubmitButton key={value} name="choice" value={value} className="btn btn-line">
          {label}
        </SubmitButton>
      ))}
    </>
  );
}

export function SubmitButton({
  children,
  className = "btn btn-action",
  ...props
}: { children: ReactNode; className?: string; name?: string; value?: string }) {
  const { pending } = useContext(FormState);
  return (
    <button type="submit" disabled={pending} className={className} {...props}>
      {children}
    </button>
  );
}

type Shared = { label: string; name: string; hint?: string; className?: string };

export const useError = (name: string) => useContext(FormState).result?.errors?.[name];

export function AdminInput({ name, ...props }: Shared & Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "name">) {
  return <TextField name={name} error={useError(name)} {...props} />;
}

export function AdminTextarea({
  name,
  label,
  hint,
  className,
  ...props
}: Shared & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className" | "name">) {
  return (
    <Field label={label} hint={hint} className={className} error={useError(name)}>
      {(field) => <textarea {...field} {...props} name={name} className="field" />}
    </Field>
  );
}

export function AdminSelect({
  name,
  label,
  hint,
  className,
  children,
  ...props
}: Shared & Omit<SelectHTMLAttributes<HTMLSelectElement>, "className" | "name">) {
  return (
    <Field label={label} hint={hint} className={className} error={useError(name)}>
      {(field) => (
        <select {...field} {...props} name={name} className="field">
          {children}
        </select>
      )}
    </Field>
  );
}
