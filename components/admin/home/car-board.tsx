"use client";

import { ChevronLeft, ChevronRight, Phone } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { NextStep } from "@/components/admin/home/next-step";
import { GarageLogo, Plate } from "@/components/admin/plate";
import { STAGES, stageLabel, type Stage } from "@/lib/admin/stages";
import type { WorkshopCar } from "@/lib/admin/workshop";

const SHOWN = 8;
/** Le même seuil que « L'accueil sur un écran » dans globals.css. */
const ONE_SCREEN = "(min-width: 1024px) and (min-height: 620px)";
/** Hauteur minimale d'une ligne, en pixels : la prestation prend deux lignes tant que l'écran est étroit. */
const rowHeight = () => (matchMedia("(min-width: 1440px)").matches ? 60 : 64);

/** Combien de lignes tiennent dans la hauteur restante ; `null` quand la page défile. */
function useFit() {
  const list = useRef<HTMLUListElement>(null);
  const [fit, setFit] = useState<number | null>(null);
  useEffect(() => {
    const query = matchMedia(ONE_SCREEN);
    const observer = new ResizeObserver(([{ contentRect }]) => setFit(query.matches ? Math.max(1, Math.floor(contentRect.height / rowHeight())) : null));
    observer.observe(list.current!);
    return () => observer.disconnect();
  }, []);
  return [list, fit] as const;
}

/** Toutes les voitures qui attendent un geste, rangées dans l'ordre de l'atelier. Une étape touchée filtre la liste. */
export function CarBoard({ cars }: { cars: WorkshopCar[] }) {
  const [picked, pick] = useState<Stage | null>(null);
  // La dernière voiture d'une étape vient d'avancer : on revient à toutes.
  const stage = cars.some((car) => car.stage === picked) ? picked : null;
  const [all, setAll] = useState(false);
  const found = stage ? cars.filter((car) => car.stage === stage) : cars;
  const [list, fit] = useFit();
  const [asked, setPage] = useState(0);
  const pages = fit ? Math.max(1, Math.ceil(found.length / fit)) : 1;
  const page = Math.min(asked, pages - 1);
  const first = fit ? page * fit : 0;
  const rows = fit ? found.slice(first, first + fit) : all || stage ? found : found.slice(0, SHOWN);
  const turn = "grid size-11 place-items-center rounded hover:bg-mist active:bg-line disabled:pointer-events-none disabled:opacity-35";

  return (
    <section aria-labelledby="voitures" className="cars">
      <div className="flex items-center justify-between gap-4">
        <h2 id="voitures" className="title title-md">
          Voitures à suivre
        </h2>
        {pages > 1 && (
          <div className="-mr-3 flex items-center">
            <p aria-live="polite" className="mr-2 text-sm tabular-nums text-dim">
              {rows.length > 1 ? `${first + 1} à ${first + rows.length}` : first + 1} sur {found.length}
            </p>
            <button type="button" aria-label="Voitures précédentes" disabled={page === 0} onClick={() => setPage(page - 1)} className={turn}>
              <ChevronLeft aria-hidden className="size-5" />
            </button>
            <button type="button" aria-label="Voitures suivantes" disabled={page === pages - 1} onClick={() => setPage(page + 1)} className={turn}>
              <ChevronRight aria-hidden className="size-5" />
            </button>
          </div>
        )}
      </div>
      <div role="group" aria-label="Filtrer par étape" className="stages">
        {STAGES.map(({ key, label }) => {
          const count = cars.filter((car) => car.stage === key).length;
          return (
            <button key={key} type="button" data-stage={key} disabled={count === 0} aria-pressed={stage === key} onClick={() => {
                pick(stage === key ? null : key);
                setPage(0);
              }}
            >
              <span className="stage-count">{count}</span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
      {rows.length === 0 && <p className="py-6 text-dim">Aucune voiture en attente. Ajoutez la prochaine.</p>}
      <ul ref={list} className="car-list divide-y divide-line" style={{ "--fit": fit ?? undefined } as CSSProperties}>
        {rows.map((car) => (
          <li key={car.id} data-car={car.id} className="car-row">
            <Plate value={car.plate} className="car-plate" />
            <div className="car-name">
              <Link scroll={false} href={`/admin/rendez-vous/${car.id}`} className="block truncate font-bold underline-offset-4 hover:underline">
                {car.title}
              </Link>
              <p className="flex items-center gap-2 text-sm leading-snug text-dim">
                <GarageLogo site={car.site} />
                <span className="car-service">
                  {car.service}
                  {car.photos > 0 && `, ${car.photos} photo${car.photos > 1 ? "s" : ""}`}
                </span>
              </p>
            </div>
            <div className="car-client">
              <p className="truncate font-semibold">{car.customer}</p>
              <a href={car.tel} className="whitespace-nowrap text-sm tabular-nums text-dim underline-offset-4 hover:text-ink hover:underline">
                {car.phone}
              </a>
            </div>
            <div className="car-state">
              <p data-stage={car.stage} className="car-stage">{stageLabel(car.stage)}</p>
              <p className={`text-sm tabular-nums ${car.late ? "font-semibold text-action" : "text-dim"}`}>{car.note}</p>
              {car.progress !== null && (
                <span aria-hidden className="car-time">
                  <span className={car.late ? "bg-action" : "bg-live"} style={{ width: `${Math.round(car.progress * 100)}%` }} />
                </span>
              )}
            </div>
            <div className="car-acts">
              <a href={car.tel} className="act act-call" aria-label={`Appeler ${car.customer}`} title={`Appeler ${car.customer}`}>
                <Phone aria-hidden className="size-[18px]" />
                <span className="md:sr-only">Appeler</span>
              </a>
              <NextStep id={car.id} stage={car.stage} invoice={car.invoice} canConfirm={car.canConfirm} />
            </div>
          </li>
        ))}
      </ul>
      {!fit && found.length > rows.length && (
        <button type="button" onClick={() => setAll(true)} className="act car-more mt-3 w-full">
          Voir les {found.length} voitures
        </button>
      )}
    </section>
  );
}
