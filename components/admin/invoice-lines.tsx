"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { formatEuros } from "@/lib/format";
import { invoiceTotals, parseQuantity, parseSignedEuros, type InvoiceLine } from "@/lib/invoice-math";

/** Désignations déjà facturées et articles du stock, avec leur dernier prix. */
export type PriceBook = { label: string; price: string }[];
export type DraftLine = { code?: string; label: string; quantity: string; price: string };

const BLANK: DraftLine = { code: "", label: "", quantity: "1", price: "" };
const MAX_LINES = 40;

/**
 * `onChange` doit garder la même identité d'un rendu à l'autre.
 * `keepBlank` : un prix laissé vide au départ le reste, au lieu de reprendre le dernier connu.
 */
type Props = { first: DraftLine[]; book: PriceBook; keepBlank?: boolean; onChange?: (lines: InvoiceLine[]) => void };

/** Une ligne sans prix lisible ne compte pas encore. */
const readLines = (lines: DraftLine[]) =>
  lines.flatMap(({ code, label, quantity, price }) => {
    const read = { code: code?.trim(), label: label.trim(), quantity: parseQuantity(quantity), unitCents: parseSignedEuros(price) };
    return read.quantity === null || read.unitCents === null ? [] : [read as InvoiceLine];
  });

/** Choisir une désignation connue remplit son prix, et en changer le recalcule ; un prix tapé n'est jamais remplacé. */
export function InvoiceLines({ first, book, keepBlank = false, onChange }: Props) {
  const listId = useId();
  const priceOf = (label: string) => book.find((entry) => entry.label === label)?.price ?? "";
  const [lines, setLines] = useState(() =>
    (first.length ? first : [BLANK]).map((line, key) => ({
      ...line,
      price: line.price || (keepBlank ? "" : priceOf(line.label)),
      typed: line.price !== "",
      key,
    })),
  );
  const [nextKey, setNextKey] = useState(lines.length);

  const change = (key: number, patch: Partial<DraftLine & { typed: boolean }>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  useEffect(() => onChange?.(readLines(lines)), [lines, onChange]);

  // Hors taxes ou non, le total à payer est le même : la TVA se déduit du TTC.
  const { totalCents } = invoiceTotals(readLines(lines), true);

  return (
    <div>
      <datalist id={listId}>
        {book.map(({ label }) => (
          <option key={label} value={label} />
        ))}
      </datalist>
      <ul className="space-y-4">
        {lines.map((line, index) => (
            <li key={line.key} className={`grid items-center gap-2 ${lines.length > 1 ? "grid-cols-[3.75rem_1fr_1fr_2.75rem]" : "grid-cols-[3.75rem_1fr_1fr]"}`}>
              <input
                name="label"
                list={listId}
                autoComplete="off"
                aria-label={`Désignation, ligne ${index + 1}`}
                placeholder="Pare-brise, pose comprise"
                maxLength={200}
                value={line.label}
                onChange={(event) => {
                  const label = event.target.value;
                  change(line.key, { label, ...(line.typed ? {} : { price: priceOf(label) }) });
                }}
                className="field col-span-full"
              />
              <input
                name="quantity"
                aria-label={`Quantité, ligne ${index + 1}`}
                inputMode="decimal"
                value={line.quantity}
                onChange={(event) => change(line.key, { quantity: event.target.value })}
                className="field px-2 text-center tabular-nums"
              />
              <input
                name="code"
                autoComplete="off"
                aria-label={`Code ou référence, ligne ${index + 1}`}
                placeholder="Code"
                maxLength={40}
                value={line.code ?? ""}
                onChange={(event) => change(line.key, { code: event.target.value })}
                className="field min-w-0"
              />
              <input
                name="price"
                aria-label={`Prix unitaire TTC en euros, ligne ${index + 1}`}
                placeholder="Prix TTC"
                inputMode="text"
                value={line.price}
                onChange={(event) => change(line.key, { price: event.target.value, typed: event.target.value !== "" })}
                className="field min-w-0 text-right tabular-nums"
              />
              {lines.length > 1 && (
                <button
                  type="button"
                  aria-label={`Retirer la ligne ${index + 1}`}
                  onClick={() => setLines((current) => current.filter(({ key }) => key !== line.key))}
                  className="col-start-[-2] grid size-11 place-items-center rounded text-dim hover:bg-mist hover:text-ink"
                >
                  <X aria-hidden className="size-5" />
                </button>
              )}
            </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <button
          type="button"
          disabled={lines.length >= MAX_LINES}
          onClick={() => {
            setLines((current) => [...current, { ...BLANK, typed: false, key: nextKey }]);
            setNextKey(nextKey + 1);
          }}
          className="flex min-h-12 items-center gap-2 font-semibold text-dim hover:text-ink"
        >
          <Plus aria-hidden className="size-5" />
          Ajouter une ligne
        </button>
        <dl className="ml-auto flex items-baseline gap-5 py-2 tabular-nums">
          <dt className="text-dim">Total TTC</dt>
          <dd className="text-2xl font-bold tracking-tight">{formatEuros(totalCents)}</dd>
        </dl>
      </div>
    </div>
  );
}
