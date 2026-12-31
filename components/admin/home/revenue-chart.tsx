"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { formatEuros } from "@/lib/format";

type Props = {
  /** Cumul du mois en cours, jusqu'à aujourd'hui. */
  current: number[];
  previous: number[];
  days: number;
  monthLabel: string;
  previousLabel: string;
};

/** Un trait droit d'un jour à l'autre : la courbe ne montre que de vraies valeurs. */
const trace = (points: [number, number][]) => points.map(([x, y], index) => `${index ? "L" : "M"}${x} ${y}`).join("");

/** Trois ou quatre graduations rondes, en centimes. */
function scale(max: number) {
  const rough = Math.max(max, 10_000) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= rough)!;
  return Array.from({ length: Math.ceil(max / step) || 1 }, (_, index) => (index + 1) * step);
}

const round = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const dayLabel = (index: number) => (index === 0 ? "1er" : String(index + 1));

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

export function RevenueChart({ current, previous, days, monthLabel, previousLabel }: Props) {
  const now = useGlide(current);
  const before = useGlide(previous);
  const [aimed, setAimed] = useState<number | null>(null);
  const ticks = scale(Math.max(...current, ...previous));
  const top = ticks.at(-1)!;
  const spot = (cents: number, day: number): [number, number] => [(day / (days - 1)) * 100, 100 - (Math.max(0, cents) / top) * 100];
  const line = now.map(spot);
  const index = Math.min(aimed ?? now.length - 1, now.length - 1);
  const [x, y] = line[index];
  // Un mois plus court s'arrête à son dernier jour.
  const beforeIndex = Math.min(index, before.length - 1);
  const gap = Math.round(now[index] - before[beforeIndex]);

  function aim(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const day = Math.round(((event.clientX - box.left) / box.width) * (days - 1));
    setAimed(Math.max(0, Math.min(now.length - 1, day)));
  }

  return (
    <section className="chart" aria-label={`Facturé en ${monthLabel}`}>
      <h2 className="title title-md">Facturé en {monthLabel}</h2>
      <p className="mt-2 whitespace-nowrap text-[2.125rem] font-semibold leading-tight tracking-[-0.035em] tabular-nums">
        {formatEuros(Math.round(now[index]))}
      </p>
      <p className="mt-1 text-sm tabular-nums text-dim">
        {gap === 0 ? "Autant" : `${round.format(Math.abs(gap) / 100)} de ${gap > 0 ? "plus" : "moins"}`} qu&apos;au {dayLabel(beforeIndex)} {previousLabel}
      </p>
      <div className="chart-body mt-6 grid grid-cols-[1fr_auto] gap-x-3 text-live">
        <div
          role="img"
          aria-label={`${formatEuros(current.at(-1) ?? 0)} en ${monthLabel}, contre ${formatEuros(previous.at(-1) ?? 0)} sur tout ${previousLabel}`}
          onPointerMove={aim}
          onPointerLeave={() => setAimed(null)}
          className="chart-plot relative h-44 touch-pan-y"
        >
          {[0, ...ticks].map((tick) => (
            <span key={tick} className="absolute inset-x-0 h-px bg-line" style={{ top: `${100 - (tick / top) * 100}%` }} />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <path d={`${trace(line)}L${line.at(-1)![0]} 100L0 100Z`} fill="currentColor" opacity=".08" />
            <path d={trace(before.map(spot))} fill="none" className="stroke-dim" strokeOpacity=".7" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
            <path d={trace(line)} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {aimed !== null && <span className="absolute inset-y-0 w-px bg-current" style={{ left: `${x}%` }} />}
          <span className="absolute -ml-[5px] -mt-[5px] size-2.5 rounded-full bg-current ring-[3px] ring-white" style={{ left: `${x}%`, top: `${y}%` }} />
        </div>
        <div aria-hidden className="relative w-[3.25rem] text-right text-xs tabular-nums text-dim">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${100 - (tick / top) * 100}%` }}>
              {round.format(tick / 100)}
            </span>
          ))}
        </div>
        <div aria-hidden className="relative mt-2 h-4 text-xs tabular-nums text-dim">
          {[0, 7, 14, 21, 28].map((day) => (
            <span key={day} className={`absolute ${day ? "-translate-x-1/2" : ""}`} style={{ left: `${(day / (days - 1)) * 100}%` }}>
              {dayLabel(day)}
            </span>
          ))}
        </div>
      </div>
      <p aria-hidden className="chart-legend mt-4 flex gap-6 text-sm text-dim">
        <span className="flex items-center gap-2 first-letter:uppercase">
          <span className="h-[3px] w-4 rounded-full bg-live" />
          <span className="first-letter:uppercase">{monthLabel}</span>
        </span>
        <span className="flex items-center gap-2">
          <span className="w-4 border-t-2 border-dashed border-dim/70" />
          <span className="first-letter:uppercase">{previousLabel}</span>
        </span>
      </p>
    </section>
  );
}
