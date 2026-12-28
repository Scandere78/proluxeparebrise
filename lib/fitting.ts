import { parseRates } from "@/lib/validation";

const RANGE = /(\d{2}) à (\d{2}) pouces/;
const PRICE = /^(\d+)(?:,(\d{1,2}))?\s*€ par pneu$/;

/** Prix du montage d'un pneu, lu dans les tarifs des réglages : « Pneu de 10 à 19 pouces : 25 € par pneu ». */
export function fittingCents(rates: string, diameter: number | null): number | null {
  if (!diameter) return null;
  for (const { label, price } of parseRates(rates)) {
    const range = RANGE.exec(label);
    const amount = PRICE.exec(price);
    if (range && amount && diameter >= Number(range[1]) && diameter <= Number(range[2])) {
      return Number(amount[1]) * 100 + Number((amount[2] ?? "").padEnd(2, "0"));
    }
  }
  return null;
}
