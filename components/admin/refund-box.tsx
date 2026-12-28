"use client";

import { useState } from "react";
import { refund } from "@/app/actions/admin-shop";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { formatEuros } from "@/lib/format";
import { parseEuros } from "@/lib/validation";

type Props = { id: string; givenCents: number; leftCents: number; name: string; cancels: boolean };

/** Rend tout, ou seulement les articles rapportés. */
export function RefundBox({ id, givenCents, leftCents, name, cancels }: Props) {
  const [typed, setTyped] = useState((leftCents / 100).toFixed(2).replace(".", ","));
  const cents = parseEuros(typed);
  const valid = cents !== null && cents > 0 && cents <= leftCents;
  const all = cents === leftCents;
  return (
    <div className="flex flex-wrap items-end gap-x-5 gap-y-2 border-t border-line pt-4">
      <label className="block">
        <span className="mb-1.5 block font-bold">Somme à rendre</span>
        <input value={typed} onChange={(event) => setTyped(event.target.value)} inputMode="decimal" aria-invalid={!valid} className="field w-32 tabular-nums" />
      </label>
      {valid ? (
        <ConfirmButton
          key={cents}
          label={all && cancels ? "Annuler et rembourser" : "Rembourser"}
          title={`Rembourser ${formatEuros(cents)} ?`}
          text={`La somme repart sur la carte de ${name}, et un mail le prévient. Ce geste ne s'annule pas.${!all && cancels ? " Le stock ne bouge pas : la commande entière revient en rayon une fois tout remboursé." : ""}`}
          action={() => refund(id, cents, givenCents)}
        />
      ) : (
        <p className="py-3 text-sm font-bold text-action">{formatEuros(leftCents)} au plus</p>
      )}
    </div>
  );
}
