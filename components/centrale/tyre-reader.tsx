"use client";

import { useState } from "react";

const MARKS = [
  { id: "largeur", text: "205", angle: -43, name: "La largeur", detail: "205 millimètres d'un flanc à l'autre." },
  {
    id: "hauteur",
    text: "/55",
    angle: -18,
    name: "La hauteur",
    detail: "Le flanc mesure 55 % de la largeur. Plus le chiffre est petit, plus le pneu est bas.",
  },
  { id: "diametre", text: "R16", angle: 7, name: "Le diamètre", detail: "16 pouces, la taille de votre jante." },
  {
    id: "charge",
    text: "91",
    angle: 29,
    name: "L'indice de charge",
    detail: "91 veut dire 615 kg par pneu. Ne descendez jamais sous l'indice d'origine de votre voiture.",
  },
  {
    id: "vitesse",
    text: "V",
    angle: 45,
    name: "L'indice de vitesse",
    detail: "V autorise jusqu'à 240 km/h. Prenez au moins l'indice d'origine.",
  },
] as const;

/** Toucher un repère fait tourner le pneu jusqu'à l'amener en haut. */
export function TyreReader() {
  const [current, setCurrent] = useState(0);
  const mark = MARKS[current];

  return (
    <div className="mt-10">
      <div role="group" aria-label="Repères du flanc" className="flex justify-center gap-1 sm:gap-2">
        {MARKS.map(({ id, text, name }, index) => (
          <button
            key={id}
            type="button"
            aria-pressed={index === current}
            aria-label={`${text}, ${name}`}
            onClick={() => setCurrent(index)}
            className={`title min-h-14 min-w-12 border-b-4 px-2 text-[1.75rem] transition-colors sm:px-4 sm:text-5xl ${
              index === current ? "border-ink text-ink" : "border-transparent text-ink/70 hover:text-ink"
            }`}
          >
            {text}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="mx-auto mt-5 min-h-[6.5rem] max-w-md text-center">
        <p className="text-xl font-bold">{mark.name}</p>
        <p className="mt-1">{mark.detail}</p>
      </div>

      <div className="relative -mx-5 mt-4 h-[13rem] sm:mx-auto max-w-5xl overflow-hidden sm:h-[22rem]">
        <svg
          viewBox="0 0 1000 1000"
          aria-hidden
          className="absolute left-1/2 top-0 w-[46rem] -translate-x-1/2 sm:w-[64rem] sm:max-w-none"
        >
          <defs>
            <radialGradient id="flanc" cx="500" cy="500" r="490" gradientUnits="userSpaceOnUse">
              <stop offset="0.6" stopColor="#101214" />
              <stop offset="0.64" stopColor="#2c3034" />
              <stop offset="0.8" stopColor="#1f2225" />
              <stop offset="0.93" stopColor="#34383d" />
              <stop offset="1" stopColor="#121416" />
            </radialGradient>
            <radialGradient id="reflet" cx="500" cy="60" r="420" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
          </defs>
          <g className="tyre-turn" style={{ transform: `rotate(${-mark.angle}deg)` }}>
            {/* crampons de la bande de roulement */}
            <circle cx="500" cy="500" r="488" fill="none" stroke="#0c0e10" strokeWidth="20" strokeDasharray="21 4.55" />
            <circle cx="500" cy="500" r="480" fill="url(#flanc)" />
            <circle cx="500" cy="500" r="452" fill="none" stroke="#000" strokeOpacity="0.5" strokeWidth="26" strokeDasharray="2.5 6.9" />
            <circle cx="500" cy="500" r="434" fill="none" stroke="#4a4f55" strokeWidth="2" />
            <circle cx="500" cy="500" r="330" fill="none" stroke="#4a4f55" strokeWidth="3" />
            <circle cx="500" cy="500" r="318" fill="none" stroke="#0a0b0c" strokeWidth="8" />
            {MARKS.map(({ id, text, angle }, index) => (
              <text
                key={id}
                transform={`rotate(${angle} 500 500)`}
                x="500"
                y="150"
                textAnchor="middle"
                className="title"
                fontSize="78"
                fill={index === current ? "#fff200" : "#8b929a"}
                style={{ transition: "fill 300ms" }}
              >
                {text}
              </text>
            ))}
          </g>
          <circle cx="500" cy="500" r="480" fill="url(#reflet)" />
        </svg>
      </div>
    </div>
  );
}
