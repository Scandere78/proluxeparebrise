"use client";

import Link from "next/link";
import { useError } from "@/components/admin/admin-form";
import { CheckField } from "@/components/site/form-parts";
import type { Site } from "@/lib/generated/prisma/enums";
import { KNOWN_ISSUERS } from "@/lib/known-issuer";

/** À la première facture d'un garage : son identité est déjà remplie, il la confirme d'une case. */
export function IdentityCheck({ site }: { site: Site }) {
  const error = useError("identity");
  const { legalName, legalForm, capital, siret, vatNumber, headOffice } = KNOWN_ISSUERS[site];
  if (!capital) {
    return (
      <div className="mb-2 rounded-tile bg-mist p-5">
        <p className="font-bold">Il manque le capital de {legalName}</p>
        <p className="mt-1 text-dim">Il doit figurer sur chaque facture. Ajoutez-le une fois, puis revenez ici.</p>
        <Link href={`/admin/reglages?site=${site}#factures`} target="_blank" className="link inline-block py-2">
          Le remplir dans un nouvel onglet
        </Link>
        {error && <p role="alert">{error}</p>}
      </div>
    );
  }
  return (
    <div className="mb-2 rounded-tile bg-mist p-5">
      <p className="font-bold">Première facture de ce garage</p>
      <p className="mt-1 text-dim">
        {legalName}, {legalForm} au capital de {capital.replace(/ /g, "\u00a0")}, SIRET {siret}, {headOffice}. TVA à 20 %, numéro {vatNumber}.
      </p>
      <CheckField name="identity" error={error}>
        Ces informations sont exactes
      </CheckField>
      <Link href={`/admin/reglages?site=${site}#factures`} target="_blank" className="link inline-block py-2">
        Les corriger dans un nouvel onglet
      </Link>
    </div>
  );
}
