"use client";

import { settleInvoice } from "@/app/actions/admin-invoices";
import { QuickButton } from "@/components/admin/quick-button";
import { PAYMENT_METHODS } from "@/lib/invoice-schemas";

const SHORT = { "Carte bancaire": "Carte", Espèces: "Espèces", Virement: "Virement", Chèque: "Chèque" } as const;

/** L'argent est arrivé : on touche le moyen de paiement, c'est noté. */
export function Collect({ id, paidBy, paidOn }: { id: string; paidBy: string; paidOn: string | null }) {
  if (paidOn) {
    return (
      <p>
        <b>Encaissée</b> le {paidOn}
        {paidBy && `, ${paidBy.toLowerCase()}`}
      </p>
    );
  }
  return (
    <div>
      <p className="mb-2 font-bold">À encaisser, réglée par</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PAYMENT_METHODS.map((method) => (
          <QuickButton key={method} action={() => settleInvoice(id, method)} undo={() => settleInvoice(id, null)}>
            {SHORT[method]}
          </QuickButton>
        ))}
      </div>
    </div>
  );
}
