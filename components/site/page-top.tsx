import type { ReactNode } from "react";

/** Haut des pages intérieures : la couleur du garage continue sous l'en-tête. */
export function PageTop({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="on-dark bg-hero pb-14 pt-6 text-center text-white lg:pb-20 lg:pt-10">
      <div className="wrap">
        <h1 className="title title-lg mx-auto max-w-3xl">{title}</h1>
        {children && <div className="mx-auto mt-4 max-w-2xl text-pretty text-lg">{children}</div>}
      </div>
    </div>
  );
}
