"use client";

import { useState, type CSSProperties } from "react";

export type TyreSize = { diameter: number; width: number; height: number; stock: number };

/** Une voiture prend quatre pneus : en dessous, la taille ne fait pas un jeu complet. */
const FULL_SET = 4;
const sum = (sizes: TyreSize[]) => sizes.reduce((total, { stock }) => total + stock, 0);

/** Le stock par pouce ; un pouce touché montre ses tailles. */
export function TyreSizes({ sizes }: { sizes: TyreSize[] }) {
  const inches = [...new Set(sizes.map(({ diameter }) => diameter))];
  const byInch = inches.map((inch) => ({ inch, stock: sum(sizes.filter(({ diameter }) => diameter === inch)) }));
  const most = Math.max(...byInch.map(({ stock }) => stock), 1);
  const [picked, pick] = useState<number | null>(null);
  // La dernière taille d'un pouce vient d'être vendue : on revient au plus fourni.
  const inch = byInch.some((one) => one.inch === picked) ? picked : byInch.find(({ stock }) => stock === most)?.inch;

  if (!sizes.length) return <p className="widget-empty">Aucun pneu avec sa taille en stock. Ajoutez le premier dans Produits.</p>;
  return (
    <div className="tyres">
      <div role="group" aria-label="Diamètre" className="tyre-inches">
        {byInch.map(({ inch: one, stock }) => (
          <button key={one} type="button" aria-pressed={one === inch} aria-label={`${one} pouces, ${stock} ${stock > 1 ? "pneus" : "pneu"}`} onClick={() => pick(one)} style={{ "--share": stock / most } as CSSProperties}>
            <b>{stock}</b>
            <i aria-hidden />
            <span>{one}&quot;</span>
          </button>
        ))}
      </div>
      <ul aria-label={`Tailles en ${inch} pouces`} className="tyre-sizes">
        {sizes
          .filter(({ diameter }) => diameter === inch)
          .map(({ width, height, diameter, stock }) => (
            <li key={`${width}/${height}`}>
              <span>
                {width}/{height} R{diameter}
              </span>
              <span className="text-dim">{stock < FULL_SET && "Pas un jeu complet"}</span>
              <b>{stock}</b>
            </li>
          ))}
      </ul>
    </div>
  );
}
