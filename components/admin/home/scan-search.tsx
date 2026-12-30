"use client";

import { ScanBarcode } from "lucide-react";
import { useRef } from "react";
import { useScannerKeys } from "@/components/admin/storage/use-scanner-keys";

/** Le curseur attend déjà la douchette : un code scanné n'importe où sur l'accueil cherche la pièce. */
export function ScanSearch() {
  const field = useRef<HTMLInputElement>(null);
  useScannerKeys(field);
  return (
    <form action="/admin/produits" role="search" className="desk-scan">
      <ScanBarcode aria-hidden className="size-5 shrink-0" />
      <input ref={field} name="q" type="search" required maxLength={60} autoComplete="off" aria-label="Scanner ou chercher une pièce" placeholder="Scannez un code-barres, ou tapez un nom ou une référence" />
      <button type="submit" className="btn btn-line">
        Chercher
      </button>
    </form>
  );
}
