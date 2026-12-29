"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-action">
      <Printer aria-hidden className="size-5" />
      Imprimer les étiquettes
    </button>
  );
}
