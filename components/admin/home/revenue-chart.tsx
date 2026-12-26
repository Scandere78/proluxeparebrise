"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { formatEuros } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";

type Props = {
  /** Cumul du mois en cours, jusqu'à aujourd'hui. */
  current: number[];
  previous: number[];
  days: number;
  monthLabel: string;
  previousLabel: string;
  garage: Site | null;
};

const STROKE = { PROLUXE: "text-proluxe", CENTRALE: "text-centrale", BOTH: "text-brand" };

/** Courbe douce entre deux jours, sans jamais dépasser les vraies valeurs. */
function smooth(points: [number, number][]) {
  return points.reduce((path, [x, y], index) => {
    if (index === 0) return `M${x} ${y}`;
    const [px, py] = points[index - 1];
    const half = (px + x) / 2;
    return `${path}C${half} ${py} ${half} ${y} ${x} ${y}`;
  }, "");
}

/** Fait glisser les valeurs vers les nouvelles, depuis ce qui est affiché à l'instant. */
function useGlide(target: number[]) {
  const [shown, setShown] = useState(target);
  const live = useRef(target);
  const key = target.join();
  useEffect(() => {
    const goal = key.split(",").map(Number);
    const from = goal.map((value, index) => live.current[index] ?? value);
    if (from.join() === key && live.current.length === goal.length) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = still ? 1 : Math.min(1, Math.max(0, now - start) / 480);
      const eased = 1 - (1 - t) ** 3;
      live.current = goal.map((value, index) => (t === 1 ? value : from[index] + (value - from[index]) * eased));
      setShown(live.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [key]);
  return shown;
}

export function RevenueChart({ current, previous, days, monthLabel, previousLabel, garage }: Props) {
  const now = useGlide(current);
  const before = useGlide(previous);
  const [aimed, setAimed] = useState<number | null>(null);

  const top = Math.max(1, ...now, ...before);
  const spot = (cents: number, index: number): [number, number] => [
    (index / (days - 1)) * 100,
    97 - (Math.max(0, cents) / top) * 92,
  ];
  const line = now.map(spot);
  const index = Math.min(aimed ?? now.length - 1, now.length - 1);
  const [x, y] = line[index];
  const total = Math.round(now[index]);

  function aim(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const day = Math.round(((event.clientX - box.left) / box.width) * (days - 1));
    setAimed(Math.max(0, Math.min(now.length - 1, day)));
  }

  return (
    <section aria-label={`Facturé en ${monthLabel}`}>
      <h2 className="text-lg font-semibold text-dim">Facturé en {monthLabel}</h2>
      <p className="mt-1 whitespace-nowrap text-[clamp(2.5rem,11vw,4.25rem)] font-bold leading-tight tracking-[-0.05em] tabular-nums">
        {formatEuros(total)}
      </p>
      <div
        role="img"
        aria-label={`${formatEuros(current.at(-1) ?? 0)} en ${monthLabel}, contre ${formatEuros(previous.at(-1) ?? 0)} sur tout ${previousLabel}`}
        onPointerMove={aim}
        onPointerLeave={() => setAimed(null)}
        className={`relative mt-5 h-36 touch-pan-y sm:h-[12.5rem] ${STROKE[garage ?? "BOTH"]}`}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <path d={`${smooth(line)}L${line.at(-1)![0]} 100L0 100Z`} fill="currentColor" opacity=".12" />
          <path d={smooth(before.map(spot))} fill="none" stroke="#b9c9dd" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <path d={smooth(line)} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span
          className="absolute -ml-[7px] -mt-[7px] size-3.5 rounded-full bg-current ring-4 ring-white"
          style={{ left: `${x}%`, top: `${y}%` }}
        />
      </div>
      <p className="mt-3 flex justify-between text-sm text-dim">
        <span>1er</span>
        <span>
          {aimed === null ? `En gris, ${previousLabel}` : `${index === 0 ? "1er" : index + 1} ${monthLabel}`}
        </span>
        <span>{days}</span>
      </p>
    </section>
  );
}
