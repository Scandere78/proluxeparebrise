"use client";

import { Check, Plus } from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useOptimistic,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { swallowNextClick, useMove, type Place } from "@/components/admin/calendar/use-move";
import { NowLine } from "@/components/admin/home/now-line";
import { GarageLogo } from "@/components/admin/plate";
import { clockOf, minutesOf, placeDay, slotTime, spell } from "@/lib/admin/calendar";
import { SITE_LABEL } from "@/lib/admin/labels";
import type { Site } from "@/lib/generated/prisma/enums";

export type PlanCar = {
  id: string;
  site: Site;
  state: "wait" | "work" | "done";
  /** « 2026-12-26T10:00 », à l'heure de Paris : le vrai début s'il est connu, sinon l'heure prévue. */
  at: string;
  durationMin: number;
  plate: string;
  title: string;
  service: string;
};

type Props = { day: string; cars: PlanCar[]; garages: Site[]; now: number | null; openHour: number; closeHour: number };

/** En dessous, la plaque ne tiendrait plus dans son créneau. La durée écrite reste la vraie. */
const SHORTEST = 75;
const STEP = 15;
/** En dessous, c'est un clic : on ouvre la fiche. */
const DRAG_THRESHOLD = 5;
/** Le même seuil que le planning couché dans globals.css. */
const LYING = "(min-width: 1024px)";
const STATE = { wait: "attendue", work: "en cours", done: "terminée" };

const placeOf = ({ at, durationMin }: PlanCar): Place => ({ status: "CONFIRME", at, durationMin });

/** Le planning du jour. Les heures vont de gauche à droite sur ordinateur, de haut en bas sur téléphone. Une voiture attendue s'y glisse à la souris. */
export function DayPlan({ day, cars: saved, garages, now, openHour, closeHour }: Props) {
  const [cars, patch] = useOptimistic(saved, (list, { id, at, durationMin }: { id: string } & Place) =>
    list.flatMap((car) => (car.id !== id ? [car] : at?.startsWith(day) ? [{ ...car, at, durationMin }] : [])),
  );
  const save = useMove(patch, { waiting: true });
  const [held, hold] = useState<{ id: string; at: string } | null>(null);
  const stopDrag = useRef<(() => void) | null>(null);
  const justDragged = useRef(false);
  useEffect(() => () => stopDrag.current?.(), []);

  // Pendant le geste, la voiture tenue est déjà à sa nouvelle heure : les autres s'écartent.
  const shown = held ? cars.map((car) => (car.id === held.id ? { ...car, at: held.at } : car)) : cars;
  const lanes = garages.map((site) => {
    const items = placeDay(shown.filter((car) => car.site === site).map((car) => ({ ...car, durationMin: Math.max(SHORTEST, car.durationMin), real: car })));
    return { site, items, tracks: Math.max(1, ...items.map(({ columns }) => columns)) };
  });
  // L'échelle vient des voitures posées, pas de celle qu'on tient : elle ne bouge pas sous la souris.
  const starts = cars.map((car) => minutesOf(car.at));
  const from = Math.min(openHour * 60, ...starts.map((start) => Math.floor(start / 60) * 60));
  const to = Math.min(24 * 60, Math.max(closeHour * 60, ...cars.map(({ durationMin }, index) => Math.ceil((starts[index] + durationMin) / 60) * 60)));
  const hours = Array.from({ length: (to - from) / 60 }, (_, index) => from / 60 + index);
  const share = (minutes: number) => minutes / (to - from);

  /** L'heure demandée, au quart d'heure, sans sortir du planning affiché. */
  const at = (car: PlanCar, minutes: number) =>
    `${day}T${slotTime(Math.max(from, Math.min(to - car.durationMin, Math.round(minutes / STEP) * STEP)))}`;

  function move(car: PlanCar, next: string) {
    if (next !== car.at) save(car.id, placeOf(car), { ...placeOf(car), at: next });
  }

  function grab(event: ReactPointerEvent<HTMLElement>, car: PlanCar) {
    if (event.button !== 0 || event.pointerType !== "mouse" || car.state !== "wait" || !matchMedia(LYING).matches) return;
    const startX = event.clientX;
    const width = event.currentTarget.closest(".plan-track")!.getBoundingClientRect().width;
    let target: string | null = null;

    const onMove = ({ clientX }: PointerEvent) => {
      if (target === null && Math.abs(clientX - startX) < DRAG_THRESHOLD) return;
      target = at(car, minutesOf(car.at) + ((clientX - startX) / width) * (to - from));
      hold({ id: car.id, at: target });
    };
    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("keydown", onKey, true);
      stopDrag.current = null;
      hold(null);
      if (target === null) return;
      // Le clic qui suit le relâchement n'ouvre pas la fiche.
      justDragged.current = true;
      setTimeout(() => (justDragged.current = false));
    };
    const onUp = () => {
      const next = target;
      stop();
      if (next) move(car, next);
    };
    const onKey = (key: globalThis.KeyboardEvent) => {
      if (key.key !== "Escape") return;
      key.preventDefault();
      const moved = target !== null;
      stop();
      if (moved) swallowNextClick(justDragged);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("keydown", onKey, true);
    stopDrag.current = stop;
  }

  function onKeyDown(event: KeyboardEvent, car: PlanCar) {
    const step = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key];
    if (!event.altKey || !step || car.state !== "wait") return;
    event.preventDefault();
    move(car, at(car, minutesOf(car.at) + step));
  }

  function swallowClick(event: MouseEvent) {
    if (!justDragged.current) return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div className="plan" data-holding={held ? "" : undefined} style={{ "--hours": hours.length, "--rows": lanes.reduce((sum, { tracks }) => sum + tracks, 0) } as CSSProperties}>
      <h2 className="plan-heading title title-md">Planning</h2>
      <div aria-hidden className="plan-hours">
        {hours.map((hour, index) => (
          <span key={hour} style={{ "--at": index / hours.length } as CSSProperties}>
            {/* L'heure qu'il est se pose par-dessus : une étiquette à moitié cachée se lirait mal. */}
            {now !== null && now - hour * 60 > -25 && now - hour * 60 < 32 ? null : `${hour} h`}
          </span>
        ))}
      </div>
      <div className="plan-lanes">
        {lanes.map(({ site, items, tracks }) => (
          <section key={site} aria-label={SITE_LABEL[site]} className="plan-lane" style={{ "--tracks": tracks } as CSSProperties}>
            <p aria-hidden className="plan-name">
              <GarageLogo site={site} />
              {SITE_LABEL[site]}
            </p>
            <ul className="plan-track">
              {/* Une heure vide se touche pour y poser une voiture ; au clavier, le bouton « Ajouter » fait pareil. */}
              {hours.map((hour, index) => (
                <li key={hour} aria-hidden className="plan-hour" style={{ "--at": index / hours.length } as CSSProperties}>
                  <Link
                    scroll={false}
                    prefetch={false}
                    tabIndex={-1}
                    href={`/admin/rendez-vous/nouveau?le=${day}T${slotTime(hour * 60)}&garage=${site}`}
                    title={`Ajouter une voiture à ${hour} h`}
                  >
                    <Plus className="size-4" />
                  </Link>
                </li>
              ))}
              {items.map(({ item: { real }, startMin, endMin, column, columns }) => {
                const time = `${clockOf(real.at)}, ${spell(real.durationMin)}`;
                return (
                  <li key={real.id} data-held={held?.id === real.id ? "" : undefined} className="plan-slot" style={{ "--at": share(startMin - from), "--span": share(Math.min(endMin, to) - startMin), "--track": column, "--side": columns } as CSSProperties}>
                    <Link
                      scroll={false}
                      href={`/admin/rendez-vous/${real.id}`}
                      data-car={real.id}
                      draggable={false}
                      aria-keyshortcuts={real.state === "wait" ? "Alt+ArrowLeft Alt+ArrowRight" : undefined}
                      onPointerDown={(event) => grab(event, real)}
                      onClickCapture={swallowClick}
                      onKeyDown={(event) => onKeyDown(event, real)}
                      title={[real.plate, real.title, real.service, time, STATE[real.state]].filter(Boolean).join(", ")}
                      className={`plan-car plan-${real.state}`}
                    >
                      <span className="plan-title">
                        {real.state === "done" && <Check aria-hidden strokeWidth={3} className="size-3.5 shrink-0 max-lg:hidden" />}
                        <span className="truncate">{real.title}</span>
                      </span>
                      <span className="plan-plate">{real.plate || real.service}</span>
                      <span className="plan-time">{time}</span>
                      <span className="sr-only">{STATE[real.state]}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {now !== null && (
          <div className="plan-now-layer">
            <NowLine now={now} from={from} to={to} />
          </div>
        )}
      </div>
    </div>
  );
}
