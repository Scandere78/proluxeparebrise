"use client";

import Link from "next/link";
import { useState, type MouseEvent } from "react";

const ZONES = {
  conducteur: "Devant le conducteur",
  bord: "Près du bord",
  ailleurs: "Ailleurs sur la vitre",
} as const;
const SIZES = {
  petit: "Plus petit qu'une pièce de 2 €",
  grand: "Plus grand qu'une pièce de 2 €",
  fissure: "Une fissure qui file",
} as const;

type Zone = keyof typeof ZONES;
type Size = keyof typeof SIZES;

const SPOTS: Record<Zone, { x: number; y: number }> = {
  conducteur: { x: 235, y: 170 },
  bord: { x: 640, y: 62 },
  ailleurs: { x: 520, y: 180 },
};

const GLASS = "M118 40Q400 4 682 40Q738 170 766 300Q400 344 34 300Q62 170 118 40Z";

function zoneAt(x: number, y: number): Zone {
  if (x > 150 && x < 325 && y > 85 && y < 270) return "conducteur";
  const left = 118 - ((y - 40) / 260) * 84;
  return y < 62 || y > 285 || x < left + 48 || x > 800 - left - 48 ? "bord" : "ailleurs";
}

export function DamageCheck() {
  const [spot, setSpot] = useState(SPOTS.ailleurs);
  const [zone, setZone] = useState<Zone>("ailleurs");
  const [size, setSize] = useState<Size>("petit");

  const repairable = size === "petit" && zone === "ailleurs";
  const reason = repairable
    ? "Petit impact, hors du champ de vision et loin du bord : une injection de résine suffit en général, en 30 minutes environ."
    : size !== "petit"
      ? "À cette taille, la résine ne rend plus sa solidité au verre. Il faut en général changer le pare-brise, 1 h 30 environ."
      : zone === "conducteur"
        ? "Devant le conducteur, une réparation peut laisser une trace gênante. On remplace en général le pare-brise."
        : "Près du bord, le verre est sous tension et l'impact finit souvent par filer. On remplace en général le pare-brise.";
  const service = repairable ? "Réparation d'impact" : "Remplacement de pare-brise";

  function place(event: MouseEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 800;
    const y = ((event.clientY - box.top) / box.height) * 350;
    const left = 118 - ((y - 40) / 260) * 84;
    if (y < 26 || y > 318 || x < left || x > 800 - left) return;
    setSpot({ x, y });
    setZone(zoneAt(x, y));
  }

  return (
    <div className="mt-10">
      <svg
        viewBox="0 0 800 350"
        onClick={place}
        className="mx-auto w-full max-w-4xl cursor-crosshair select-none"
        aria-hidden
      >
        <defs>
          <linearGradient id="verre" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#c7dbe8" />
            <stop offset="0.48" stopColor="#e6f0f6" />
            <stop offset="0.5" stopColor="#d3e3ed" />
            <stop offset="1" stopColor="#b3cbdb" />
          </linearGradient>
          <clipPath id="vitre">
            <path d={GLASS} />
          </clipPath>
        </defs>
        <path d={GLASS} fill="url(#verre)" stroke="#14161c" strokeWidth="14" strokeLinejoin="round" />
        <g clipPath="url(#vitre)">
          {/* rétroviseur, volant et balais : on regarde depuis l'intérieur */}
          <rect x="352" y="16" width="96" height="34" rx="10" fill="#14161c" />
          <circle cx="237" cy="352" r="104" fill="none" stroke="#14161c" strokeWidth="17" opacity="0.92" />
          <path d="M165 318 330 262M470 326 655 268" stroke="#14161c" strokeWidth="6" strokeLinecap="round" />
          <rect
            x="150"
            y="85"
            width="175"
            height="185"
            rx="6"
            fill="#df1b12"
            fillOpacity={zone === "conducteur" ? 0.2 : 0.07}
            stroke="#df1b12"
            strokeWidth="2"
            strokeDasharray="7 6"
          />
        </g>
        <g transform={`translate(${spot.x} ${spot.y})`} stroke="#14161c" strokeLinecap="round" fill="none">
          {size === "fissure" ? (
            <path d="M0 0 22-9 47-2 70-16 104-8M0 0-19 12-44 8" strokeWidth="3" />
          ) : (
            <g transform={size === "grand" ? "scale(1.9)" : undefined}>
              <path
                d="M0 0 9-9M0 0 13 3M0 0 4 13M0 0-10 9M0 0-13-3M0 0-4-13M-7-7-1-10 6-7 10 0 6 8-2 9-9 4Z"
                strokeWidth="1.8"
              />
            </g>
          )}
          <circle r="4" fill="#fff" strokeWidth="2" />
        </g>
      </svg>

      <div className="mx-auto mt-8 grid max-w-4xl gap-8 md:grid-cols-2">
        <Choice
          legend="Où se trouve l'impact ?"
          name="zone"
          options={ZONES}
          value={zone}
          onChange={(value) => {
            setZone(value);
            setSpot(SPOTS[value]);
          }}
        />
        <Choice legend="Quelle taille fait-il ?" name="taille" options={SIZES} value={size} onChange={setSize} />
      </div>

      <div className="mx-auto mt-10 max-w-2xl text-center">
        <div aria-live="polite">
          <p className="title title-md">{repairable ? "Probablement réparable" : "Plutôt à remplacer"}</p>
          <p className="mt-2">{reason} Le technicien confirme sur place.</p>
        </div>
        <Link href={`/rendez-vous?prestation=${encodeURIComponent(service)}`} className="btn btn-action mt-6">
          Faire vérifier mon pare-brise
        </Link>
      </div>
    </div>
  );
}

function Choice<T extends string>(props: {
  legend: string;
  name: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-bold">{props.legend}</legend>
      {(Object.entries(props.options) as [T, string][]).map(([key, label]) => (
        <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="radio"
            name={props.name}
            checked={props.value === key}
            onChange={() => props.onChange(key)}
            className="size-5 accent-[rgb(var(--action))]"
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
