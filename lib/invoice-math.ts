import { z } from "zod";
import { parseEuros } from "@/lib/validation";

export const VAT_RATE = 20;

export const invoiceLinesSchema = z
  .array(
    z.object({
      code: z.string().max(40).optional(),
      label: z.string().min(1).max(200),
      quantity: z.number().positive().max(9999),
      /// Prix unitaire TTC ; négatif pour une remise.
      unitCents: z.number().int().min(-99_999_999).max(99_999_999),
    }),
  )
  .min(1)
  .max(40);
export type InvoiceLine = z.infer<typeof invoiceLinesSchema>[number];

/** Arrondi symétrique : un avoir vaut toujours l'exact opposé de sa facture. */
const round = (value: number) => (value < 0 ? 0 - Math.round(-value) : Math.round(value));

export const lineTotal = (line: Pick<InvoiceLine, "quantity" | "unitCents">) =>
  // Quantité en centièmes entiers : 1,15 × 0,50 € donnerait 57,49999 centimes, donc un de moins.
  round((Math.round(line.quantity * 100) * line.unitCents) / 100);

/** Le garage annonce des prix TTC : la TVA se déduit du total, pour tomber juste au centime. */
export function invoiceTotals(lines: Pick<InvoiceLine, "quantity" | "unitCents">[], vatExempt: boolean) {
  const totalCents = lines.reduce((sum, line) => sum + lineTotal(line), 0);
  const netCents = vatExempt ? totalCents : round((totalCents * 100) / (100 + VAT_RATE));
  return { totalCents, netCents, vatCents: totalCents - netCents };
}

export const netUnit = (unitCents: number, vatExempt: boolean) =>
  vatExempt ? unitCents : round((unitCents * 100) / (100 + VAT_RATE));

/** « 1,5 » → 1.5 */
export function parseQuantity(value: string): number | null {
  const clean = value.trim().replace(",", ".");
  return /^\d{1,4}(\.\d{1,2})?$/.test(clean) && Number(clean) > 0 ? Number(clean) : null;
}

/** Accepte une remise : « -20 ». */
export function parseSignedEuros(value: string): number | null {
  const clean = value.trim().replace(/^[−–]/, "-");
  if (!clean.startsWith("-")) return parseEuros(clean);
  const cents = parseEuros(clean.slice(1));
  return cents === null ? null : -cents;
}
