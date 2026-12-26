import { parseRates } from "@/lib/validation";

/** La grille des prix, tenue à jour par le garage dans ses réglages. */
export function RateList({ rates }: { rates: string }) {
  return (
    <dl className="divide-y divide-ink/20 border-y border-ink/20 text-lg">
      {parseRates(rates).map(({ label, price }) => (
        <div key={label} className="flex items-baseline justify-between gap-6 py-4">
          <dt>{label}</dt>
          <dd className="price shrink-0 text-2xl">{price}</dd>
        </div>
      ))}
    </dl>
  );
}
