import { Plus } from "lucide-react";
import Link from "next/link";
import { after } from "next/server";
import { RevenueChart } from "@/components/admin/home/revenue-chart";
import { TodoList } from "@/components/admin/home/todo-list";
import { GarageDot, Plate } from "@/components/admin/plate";
import { clock } from "@/lib/admin/calendar";
import { readGarage } from "@/lib/admin/garage";
import { purgeOldCustomers } from "@/lib/admin/purge";
import { monthlyRevenue } from "@/lib/admin/revenue";
import { readTodos } from "@/lib/admin/todos";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { parisBounds } from "@/lib/paris-time";

const long = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
const nameOf = (month: string) => monthName.format(new Date(`${month}-15T12:00:00Z`));

export default async function Dashboard() {
  await requireAdmin();
  after(purgeOldCustomers);
  const garage = await readGarage();
  const { dayStart, dayEnd } = parisBounds();
  const [revenue, cars, { todos, total }] = await Promise.all([
    monthlyRevenue(garage),
    db.appointment.findMany({
      where: { status: "CONFIRME", site: garage, scheduledAt: { gte: dayStart, lt: dayEnd } },
      orderBy: { scheduledAt: "asc" },
      include: { customer: { select: { name: true } } },
    }),
    readTodos(garage, dayStart),
  ]);

  return (
    <>
      <div className="flex items-center justify-between gap-5">
        <h1 className="title title-lg first-letter:uppercase">{long.format(new Date())}</h1>
        <Link scroll={false} href="/admin/rendez-vous/nouveau" className="btn btn-action max-sm:size-12 max-sm:p-0">
          <Plus aria-hidden className="size-5" />
          <span className="max-sm:sr-only">Rendez-vous</span>
        </Link>
      </div>

      <div className="mt-9">
        <RevenueChart
          current={revenue.current}
          previous={revenue.previous}
          days={revenue.days}
          monthLabel={nameOf(revenue.month)}
          previousLabel={nameOf(revenue.lastMonth)}
          garage={garage ?? null}
        />
      </div>

      <section className="mt-14">
        <h2 className="text-lg font-semibold text-dim">À l&apos;atelier aujourd&apos;hui</h2>
        {cars.length ? (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
            {cars.map((car) => (
              <li key={car.id}>
                <Link
                  scroll={false} href={`/admin/rendez-vous/${car.id}`}
                  className="block rounded-tile bg-mist p-5 transition-[background-color,transform] duration-150 hover:bg-line active:scale-[.985] sm:p-6"
                >
                  {car.plate && <Plate value={car.plate} className="mb-5 text-2xl sm:mb-7 sm:text-[1.75rem]" />}
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-lg font-bold tracking-tight">{car.vehicle || car.customer.name}</span>
                    <span className="whitespace-nowrap tabular-nums text-dim">{clock(car.scheduledAt!)}</span>
                  </span>
                  <span className="mt-1 flex items-center gap-2 text-dim">
                    <GarageDot site={car.site} />
                    <span className="truncate">{car.service}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-dim">Aucune voiture prévue.</p>
        )}
      </section>

      <section className="mt-14">
        <h2 className="text-lg font-semibold text-dim">À faire</h2>
        <TodoList todos={todos} total={total} />
      </section>
    </>
  );
}
