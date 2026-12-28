"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";

type FieldProps = { label: string; error?: string; hint?: string; className?: string };

export function Field({
  label,
  error,
  hint,
  className,
  children,
}: FieldProps & {
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-bold">
        {label}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": note ? `${id}-note` : undefined })}
      {note && (
        <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? "font-bold text-action" : "text-dim"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  error,
  hint,
  className,
  ...input
}: FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, "className">) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(props) => <input {...input} {...props} className="field" />}
    </Field>
  );
}

/** Piège à robots : invisible, ignoré au clavier et des lecteurs d'écran. */
export function BotTrap() {
  return (
    <div aria-hidden className="absolute -left-[9999px] size-px overflow-hidden">
      <label>
        Ne pas remplir
        <input type="text" name="site_web" tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  return (
    <p role="alert" className={message ? "font-bold text-action" : "sr-only"}>
      {message}
    </p>
  );
}

export function CheckField({ name, error, children }: { name: string; error?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1 leading-snug">
        <input
          type="checkbox"
          name={name}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? id : undefined}
          className="size-5 shrink-0 accent-[rgb(var(--action))]"
        />
        <span>{children}</span>
      </label>
      {error && (
        <p id={id} className="text-sm font-bold text-action">
          {error}
        </p>
      )}
    </div>
  );
}
