import { ChevronLeft, ChevronRight, Phone, Plus } from "lucide-react";
import Link from "next/link";
import { after } from "next/server";
import { Fragment } from "react";
import { setOrderReady } from "@/app/actions/admin-shop";
import { CarBoard } from "@/components/admin/home/car-board";
import { DayPlan } from "@/components/admin/home/day-plan";
import { KeepFresh } from "@/components/admin/home/keep-fresh";
import { PhoneViews } from "@/components/admin/home/phone-views";
import { RevenueChart } from "@/components/admin/home/revenue-chart";
import { GarageDot } from "@/components/admin/plate";
import { QuickButton } from "@/components/admin/quick-button";
import { clock, dayNear, minutesOf } from "@/lib/admin/calendar";
import { readGarage } from "@/lib/admin/garage";
import { SITE_LABEL } from "@/lib/admin/labels";
import { ORDER_TO_REFUND } from "@/lib/admin/list";
import { purgeOldCustomers } from "@/lib/admin/purge";
import { monthlyRevenue } from "@/lib/admin/revenue";
import { readWorkshop } from "@/lib/admin/workshop";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { telHref } from "@/lib/format";
import { fromParisInput, parisBounds, toParisInput } from "@/lib/paris-time";
import { getSettings } from "@/lib/settings";
import { SITES } from "@/lib/sites";

const long = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
const nameOf = (month: string) => monthName.format(new Date(`${month}-15T12:00:00Z`));

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ jour?: string | string[] }> }) {
  await requireAdmin();
  after(purgeOldCustomers);
  const { jour } = await searchParams;
  const garage = await readGarage();
  const garages = garage ? [garage] : (["PROLUXE", "CENTRALE"] as const);
  const now = new Date();
  const today = parisBounds(now);
  const day = dayNear(typeof jour === "string" ? jour : undefined, now);
  const shown = parisBounds(fromParisInput(`${day.date}T12:00`)!);
  const inDay = { gte: shown.dayStart, lt: shown.dayEnd };

  const [revenue, cars, planned, next, orders, settings] = await Promise.all([
    monthlyRevenue(garage),
    readWorkshop(garage, today, now),
    db.appointment.findMany({
      where: { status: { in: ["CONFIRME", "TERMINE"] }, site: garage, OR: [{ scheduledAt: inDay }, { startedAt: inDay }] },
      orderBy: { scheduledAt: "asc" },
      include: { customer: { select: { name: true } } },
    }),
    db.appointment.findFirst({
      where: { status: "CONFIRME", site: garage, scheduledAt: { gte: shown.dayEnd } },
      orderBy: { scheduledAt: "asc" },
      include: { customer: { select: { name: true } } },
    }),
    // Proluxe ne vend pas de pièces.
    garage === "PROLUXE"
      ? []
      : db.order.findMany({
          where: { OR: [{ status: "NOUVELLE" }, ORDER_TO_REFUND] },
          orderBy: { createdAt: "asc" },
          include: { customer: { select: { name: true, phone: true } }, items: { select: { name: true, quantity: true } } },
          take: 4,
        }),
    Promise.all(garages.map((site) => getSettings(site))),
  ]);
  const weekday = (new Date(`${day.date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const slots = settings.map(({ hours }) => hours[weekday]).filter((slot) => slot !== null);
  const arrow = "grid size-11 place-items-center rounded bg-white hover:bg-mist active:bg-line";

  const plan = (
    <section aria-label="Planning du jour" className="home-plan">
      <DayPlan
        day={day.date}
        garages={[...garages]}
        now={day.isToday ? minutesOf(toParisInput(now)) : null}
        openHour={Math.min(...slots.map(({ open }) => Number(open.slice(0, 2))), slots.length ? 24 : 9)}
        closeHour={Math.max(...slots.map(({ close }) => Math.ceil(Number(close.slice(0, 2)) + Number(close.slice(3)) / 60)), slots.length ? 0 : 19)}
        cars={planned.map((car) => {
          const start = car.startedAt && car.startedAt >= shown.dayStart && car.startedAt < shown.dayEnd ? car.startedAt : car.scheduledAt!;
          return {
            id: car.id,
            site: car.site,
            state: car.status === "TERMINE" ? "done" : car.startedAt ? "work" : "wait",
            at: toParisInput(start),
            durationMin: car.durationMin,
            plate: car.plate,
            title: car.vehicle || car.customer.name,
            service: car.service,
          };
        })}
      />
      {planned.length === 0 && (
        <p className="mt-4 text-dim">
          {slots.length ? "Aucune voiture ce jour-là." : "Garage fermé ce jour-là."}
          {next && (
            <>
              {" "}
              Prochaine voiture {long.format(next.scheduledAt!)} à {clock(next.scheduledAt!)} :{" "}
              <Link scroll={false} href={`/admin/rendez-vous/${next.id}`} className="link text-ink">
                {next.vehicle || next.customer.name}
              </Link>
            </>
          )}
        </p>
      )}
    </section>
  );

  return (
    <>
      <KeepFresh />
      <header className="home-head">
        <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2 max-sm:w-full max-sm:justify-between">
          <div>
            <h1 className="title title-lg first-letter:uppercase max-sm:!text-[1.4rem]">{long.format(shown.dayStart)}</h1>
            <p className="garage-now">
              {garages.map((site, index) => (
                <Fragment key={site}>
                  {index > 0 && <span className="mr-1">et</span>}
                  <GarageDot site={site} />
                  {garage ? SITES[site].name : SITE_LABEL[site]}
                </Fragment>
              ))}
            </p>
          </div>
          <div className="flex gap-2">
            <Link scroll={false} href={`/admin?jour=${day.previous}`} aria-label="Jour précédent" className={arrow}>
              <ChevronLeft aria-hidden className="size-5" />
            </Link>
            <Link scroll={false} href={`/admin?jour=${day.next}`} aria-label="Jour suivant" className={arrow}>
              <ChevronRight aria-hidden className="size-5" />
            </Link>
            {!day.isToday && (
              <Link scroll={false} href="/admin" className="btn btn-white min-h-11 px-4 py-2">
                Aujourd&apos;hui
              </Link>
            )}
          </div>
        </div>
        <div className="flex gap-3 max-sm:w-full">
          <Link href="/admin/factures/nouvelle" className="btn btn-white whitespace-nowrap max-sm:hidden">
            Nouvelle facture
          </Link>
          <Link scroll={false} href="/admin/rendez-vous/nouveau" className="btn btn-action whitespace-nowrap max-sm:w-full">
            <Plus aria-hidden className="size-5" />
            Ajouter une voiture
          </Link>
        </div>
      </header>

      <PhoneViews plan={plan}>
        <div className="home-grid">
          <div className="min-w-0">
            <CarBoard cars={cars} />
          </div>

          <aside aria-label="Chiffre et commandes" className="home-side">
            <RevenueChart
              current={revenue.current}
              previous={revenue.previous}
              days={revenue.days}
              monthLabel={nameOf(revenue.month)}
              previousLabel={nameOf(revenue.lastMonth)}
            />
            {orders.length > 0 && (
              <section className="home-orders">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="title title-md">Commandes à préparer</h2>
                  <Link href="/admin/commandes?statut=NOUVELLE" className="link py-1">
                    Toutes
                  </Link>
                </div>
                <ul className="mt-2 divide-y divide-line">
                  {orders.map((order) => (
                    <li key={order.id} className="py-4 lg:py-3">
                      <Link href={`/admin/commandes?numero=${order.number}`} className="font-bold underline-offset-4 hover:underline">
                        {order.customer.name}
                      </Link>
                      <p className="text-sm text-dim">{order.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}</p>
                      <div className="mt-3 flex gap-2">
                        <a href={telHref(order.customer.phone)} aria-label={`Appeler ${order.customer.name}`} className="act act-call">
                          <Phone aria-hidden className="size-[18px]" />
                        </a>
                        {order.withdrawalDue || order.refundFailedAt || order.status === "ANNULEE" ? (
                          <Link href={`/admin/commandes?numero=${order.number}`} className="act act-main">
                            À rembourser
                          </Link>
                        ) : (
                          <QuickButton action={setOrderReady.bind(null, order.id, true)} undo={setOrderReady.bind(null, order.id, false)}>
                            C&apos;est prêt
                          </QuickButton>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </PhoneViews>
    </>
  );
}
