import { Check, Plus } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { NowLine } from "@/components/admin/home/now-line";
import { GarageDot } from "@/components/admin/plate";
import { clockOf, placeDay, slotTime, spell } from "@/lib/admin/calendar";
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
const STATE = { wait: "attendue", work: "en cours", done: "terminée" };

/** Le planning du jour. Les heures vont de gauche à droite sur ordinateur, de haut en bas sur téléphone. */
export function DayPlan({ day, cars, garages, now, openHour, closeHour }: Props) {
  const lanes = garages.map((site) => {
    const items = placeDay(cars.filter((car) => car.site === site).map((car) => ({ ...car, durationMin: Math.max(SHORTEST, car.durationMin), real: car })));
    return { site, items, tracks: Math.max(1, ...items.map(({ columns }) => columns)) };
  });
  const slots = lanes.flatMap(({ items }) => items);
  const from = Math.min(openHour * 60, ...slots.map(({ startMin }) => Math.floor(startMin / 60) * 60));
  const to = Math.max(closeHour * 60, ...slots.map(({ endMin }) => Math.ceil(endMin / 60) * 60));
  const hours = Array.from({ length: (to - from) / 60 }, (_, index) => from / 60 + index);
  const share = (minutes: number) => minutes / (to - from);

  return (
    <div className="plan" style={{ "--hours": hours.length, "--rows": lanes.reduce((sum, { tracks }) => sum + tracks, 0) } as CSSProperties}>
      <h2 className="plan-heading title title-md">Planning</h2>
      <div aria-hidden className="plan-hours">
        {hours.map((hour, index) => (
          <span key={hour} style={{ "--at": index / hours.length } as CSSProperties}>
            {hour} h
          </span>
        ))}
      </div>
      <div className="plan-lanes">
        {lanes.map(({ site, items, tracks }) => (
          <section key={site} aria-label={SITE_LABEL[site]} className="plan-lane" style={{ "--tracks": tracks } as CSSProperties}>
            <p aria-hidden className="plan-name">
              <GarageDot site={site} />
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
                  <li key={real.id} className="plan-slot" style={{ "--at": share(startMin - from), "--span": share(endMin - startMin), "--track": column, "--side": columns } as CSSProperties}>
                    <Link
                      scroll={false}
                      href={`/admin/rendez-vous/${real.id}`}
                      title={[real.plate, real.title, real.service, time, STATE[real.state]].filter(Boolean).join(", ")}
                      className={`plan-car plan-${real.state} plan-${site.toLowerCase()}`}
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
