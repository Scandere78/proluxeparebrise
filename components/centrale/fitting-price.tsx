"use client";

import Image from "next/image";
import { useState } from "react";
import { parseRates } from "@/lib/validation";

const PER_TYRE = /^(\d+(?:,\d{1,2})?)\s*€ par pneu$/;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 0 });

/** Les lignes « 25 € par pneu » des réglages se multiplient, les autres prix s'affichent tels quels. */
export function FittingPrice({ rates }: { rates: string }) {
  const lines = parseRates(rates);
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(4);
  const line = lines[index] ?? lines[0];
  if (!line) return null;

  const unit = PER_TYRE.exec(line.price)?.[1];
  const total = unit ? euros.format(Number(unit.replace(",", ".")) * count) : line.price;

  return (
    <div className="mt-8 grid items-center gap-8 lg:mt-12 lg:grid-cols-[1fr_1.05fr] lg:gap-20">
      <div className="min-w-0">
        <fieldset>
          <legend className="mb-3 text-lg font-bold">Votre pneu</legend>
          <div className="divide-y divide-ink/15 border-y border-ink/15">
            {lines.map(({ label, price }, i) => (
              <label key={label} className="flex min-h-14 cursor-pointer items-center gap-3 has-[:checked]:font-bold sm:gap-4 sm:text-lg">
                <input
                  type="radio"
                  name="montage"
                  checked={i === index}
                  onChange={() => setIndex(i)}
                  className="size-5 shrink-0 accent-[rgb(var(--action))]"
                />
                <span className="flex-1">{label}</span>
                <span className="shrink-0 tabular-nums">{price}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {unit && (
          <fieldset className="mt-8">
            <legend className="mb-3 text-lg font-bold">Combien</legend>
            <div className="flex gap-2">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={n === count}
                  aria-label={n === 1 ? "1 pneu" : `${n} pneus`}
                  onClick={() => setCount(n)}
                  className={`title size-14 rounded text-2xl transition-colors ${
                    n === count ? "bg-action text-white" : "bg-white hover:bg-white/70"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
        )}
      </div>
      <div className="min-w-0 text-center">
        <div aria-hidden className="flex px-[2%]">
          {[1, 2, 3, 4].map((n) => (
            <Image
              key={n}
              src="/pieces/roue-nue.webp"
              alt=""
              width={820}
              height={820}
              sizes="13rem"
              className={`-mx-[2%] h-auto w-0 flex-1 transition-[opacity,transform] duration-300 ease-out ${
                unit && n > count ? "translate-y-4 opacity-15" : ""
              }`}
            />
          ))}
        </div>
        <p aria-live="polite" className="price mt-4 text-[4.75rem] leading-none tracking-[-0.05em] sm:text-[8.5rem]">
          {total}
        </p>
        <p className="mt-3 text-lg">{unit ? "Montage, valve et équilibrage compris" : line.label}</p>
      </div>
    </div>
  );
}
