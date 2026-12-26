import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { WeekBoard, type BoardCar } from "@/components/admin/calendar/week-board";
import { weekOf } from "@/lib/admin/calendar";
import { readGarage } from "@/lib/admin/garage";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateTime, formatDay } from "@/lib/format";
import { toParisInput } from "@/lib/paris-time";
import { getSettings } from "@/lib/settings";

const date = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
const REQUESTS_SHOWN = 4;

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ jour?: string | string[] }> }) {
  await requireAdmin();
  const { jour } = await searchParams;
  const site = await readGarage();
  const week = weekOf(typeof jour === "string" ? jour : undefined);
  const include = { customer: { select: { name: true } } };
  const [entries, requests, waiting, settings] = await Promise.all([
    db.appointment.findMany({
      where: { site, status: { in: ["CONFIRME", "TERMINE"] }, scheduledAt: { gte: week.start, lt: week.end } },
      include,
      orderBy: { scheduledAt: "asc" },
    }),
    db.appointment.findMany({ where: { site, status: "NOUVEAU" }, include, orderBy: { createdAt: "asc" }, take: REQUESTS_SHOWN }),
    db.appointment.count({ where: { site, status: "NOUVEAU" } }),
    Promise.all((site ? [site] : (["PROLUXE", "CENTRALE"] as const)).map((key) => getSettings(key))),
  ]);
  const slots = settings.flatMap(({ hours }) => hours).filter((slot) => slot !== null);
  const openHour = Math.min(...slots.map((slot) => Number(slot.open.slice(0, 2))), 10);
  const closeHour = Math.max(...slots.map((slot) => Math.ceil(Number(slot.close.replace(":", ".")))), 18);
  const [first, last] = [week.days[0], week.days[6]].map((day) => date.format(new Date(`${day}T12:00:00Z`)));
  // « 21 au 27 décembre », le mois une seule fois quand c'est le même.
  const range = first.split(" ")[1] === last.split(" ")[1] ? `${first.split(" ")[0]} au ${last}` : `${first} au ${last}`;
  const arrow = "grid size-11 place-items-center rounded hover:bg-mist";

  const cars = [...requests, ...entries].map(
    (car): BoardCar => ({
      id: car.id,
      site: car.site,
      status: car.status as BoardCar["status"],
      at: car.scheduledAt && toParisInput(car.scheduledAt),
      durationMin: car.durationMin,
      title: car.vehicle,
      plate: car.plate,
      service: car.service,
      customer: car.customer.name,
      // Une demande datée mais pas confirmée n'est pas dans la grille : sa carte dit la date retenue.
      wish: car.scheduledAt
        ? `Noté le ${formatDateTime(car.scheduledAt)}, à confirmer`
        : car.preferredDate
          ? `Voudrait le ${formatDay(car.preferredDate)}`
          : "",
    }),
  );

  return (
    <>
      <div className="mb-9 flex flex-wrap items-center gap-x-6 gap-y-3">
        <h1 className="title title-lg">Calendrier</h1>
        <div className="flex items-center gap-1 max-md:order-last max-md:-ml-3 max-md:w-full">
          <Link href={`/admin/calendrier?jour=${week.previous}`} aria-label="Semaine précédente" className={arrow}>
            <ChevronLeft aria-hidden className="size-5" />
          </Link>
          <p className="whitespace-nowrap text-lg font-semibold">
            {range}
          </p>
          <Link href={`/admin/calendrier?jour=${week.next}`} aria-label="Semaine suivante" className={arrow}>
            <ChevronRight aria-hidden className="size-5" />
          </Link>
          {!week.days.includes(week.today) && (
            <Link href="/admin/calendrier" className="btn btn-line ml-2 min-h-11 px-4 py-2">
              Aujourd&apos;hui
            </Link>
          )}
        </div>
        <Link scroll={false} href="/admin/rendez-vous/nouveau" className="btn btn-action ml-auto max-sm:size-12 max-sm:p-0">
          <Plus aria-hidden className="size-5" />
          <span className="max-sm:sr-only">Rendez-vous</span>
        </Link>
      </div>
      <WeekBoard
        days={week.days}
        today={week.today}
        cars={cars}
        waiting={waiting}
        openHour={openHour}
        closeHour={closeHour}
      />
      <Link href="/admin/rendez-vous" className="link mt-10 inline-block py-2">
        Tous les rendez-vous
      </Link>
    </>
  );
}
