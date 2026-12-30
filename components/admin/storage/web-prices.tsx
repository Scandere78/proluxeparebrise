import { formatEuros } from "@/lib/format";
import type { WebPrice } from "@/lib/find-part";

/** Les prix vus ailleurs. Celui de la boutique, c'est le garage qui le choisit. */
export function WebPrices({ prices, onUse }: { prices: WebPrice[]; onUse?: (cents: number) => void }) {
  if (!prices.length) return <p className="mt-1 text-dim">Aucun prix sûr sur internet.</p>;
  return (
    <>
    <p className="text-sm text-dim">Lus par l&apos;IA. Ouvrez la page avant de vous y fier.</p>
    <ul className="mt-2 divide-y divide-line border-y border-line">
      {prices.map(({ cents, shop, url }) => (
        <li key={shop} className="flex min-h-12 items-center gap-4">
          <b className="min-w-20 tabular-nums">{formatEuros(cents)}</b>
          <a href={url} target="_blank" rel="noreferrer" className="mr-auto min-w-0 truncate py-2.5 underline">
            {shop}
          </a>
          {onUse && (
            <button type="button" onClick={() => onUse(cents)} aria-label={`Prendre le prix de ${shop}`} className="min-h-11 shrink-0 font-bold underline">
              Prendre
            </button>
          )}
        </li>
      ))}
    </ul>
    </>
  );
}
