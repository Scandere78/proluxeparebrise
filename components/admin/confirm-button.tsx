"use client";

import { useRef, useState, useTransition } from "react";
import type { AdminResult } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";

type Props = { label: string; title: string; text: string; action: () => Promise<AdminResult | void> };

/** Réservé à ce qui ne se rattrape pas. */
export function ConfirmButton({ label, title, text, action }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  return (
    <>
      <button type="button" className="min-h-12 font-bold text-action underline" onClick={() => dialog.current?.showModal()}>
        {label}
      </button>
      <dialog ref={dialog} aria-label={title} className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded p-6 text-ink">
        <p className="title title-md">{title}</p>
        <p className="mt-3">{text}</p>
        {error && (
          <p role="alert" className="mt-3 font-bold text-action">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-action"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await attempt(action);
                if (result && !result.ok) setError(result.message);
                else dialog.current?.close();
              })
            }
          >
            {pending ? "En cours" : label}
          </button>
          <button type="button" className="btn btn-line" onClick={() => dialog.current?.close()}>
            Garder
          </button>
        </div>
      </dialog>
    </>
  );
}
