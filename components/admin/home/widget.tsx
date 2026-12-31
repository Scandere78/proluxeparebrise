import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { RevenueChart } from "@/components/admin/home/revenue-chart";
import { Plate } from "@/components/admin/plate";
import { clock } from "@/lib/admin/calendar";
import { monthlyRevenue } from "@/lib/admin/revenue";
import { readWeek } from "@/lib/admin/week";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

const long = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
export const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const nameOf = (value: string) => month.format(noon(`${value}-15`));

/** Le garage ouvert, la date, et ses gestes à lui. */
export async function DeskHead({ site, children }: { site: Site; children: ReactNode }) {
  const { today } = await readWeek(site);
  return (
    <header>
      <Image {...SITES[site].logo} alt="" priority sizes="48px" className="size-12 object-contain xl:hidden" />
      <div className="mr-auto min-w-0">
        <h1>{SITES[site].name}</h1>
        <p className="text-dim first-letter:uppercase">{long.format(noon(today))}</p>
      </div>
      {children}
    </header>
  );
}

type WidgetProps = { name: string; className: string; title: string; href?: string; more?: string; children: ReactNode };

export function Widget({ name, className, title, href, more, children }: WidgetProps) {
  return (
    <section aria-label={title} data-widget={name} className={`widget ${className}`}>
      <div className="widget-head">
        <h2>{title}</h2>
        {href && <Link href={href}>{more}</Link>}
      </div>
      {children}
    </section>
  );
}

export async function MoneyWidget({ site, className }: { site: Site; className: string }) {
  const { current, previous, days, month: now, lastMonth } = await monthlyRevenue(site);
  return (
    <div data-widget="money" className={`widget ${className}`}>
      <RevenueChart current={current} previous={previous} days={days} monthLabel={nameOf(now)} previousLabel={nameOf(lastMonth)} />
    </div>
  );
}

/** Les voitures du jour, celles qui restent d'abord. */
export async function DayCars({ site, max, empty }: { site: Site; max: number; empty: string }) {
  const week = await readWeek(site);
  const today = week.carsOn(week.today);
  const cars = [...today.filter(({ status }) => status === "CONFIRME"), ...today.filter(({ status }) => status === "TERMINE")];
  return (
    <>
      <ul className="widget-list">
        {cars.slice(0, max).map((car) => (
          <li key={car.id}>
            <Link href={`/admin/rendez-vous/${car.id}`} scroll={false} data-done={car.status === "TERMINE" ? "" : undefined} className="day-car">
              <time>{clock(car.scheduledAt!)}</time>
              <span>
                <b>{car.vehicle || car.customer.name}</b>
                {car.service}
              </span>
              <Plate value={car.plate} />
              <em>{car.status === "TERMINE" ? "Terminée" : car.startedAt ? "En cours" : "Attendue"}</em>
            </Link>
          </li>
        ))}
        {cars.length === 0 && <li className="widget-empty">{empty}</li>}
      </ul>
      {cars.length > max && (
        <Link href="/admin/jour" className="widget-rest">
          Voir les {cars.length} voitures
        </Link>
      )}
    </>
  );
}

/** Ce qui attend, avec son nombre. Un zéro s'efface sans disparaître : la liste garde sa place. */
export function WorkList({ work }: { work: { label: string; value: number; href: string }[] }) {
  return (
    <ul className="widget-list">
      {work.map(({ label, value, href }) => (
        <li key={label}>
          <Link href={href} data-empty={value === 0 ? "" : undefined} className="work-line">
            {label}
            <b>{value}</b>
          </Link>
        </li>
      ))}
    </ul>
  );
}
