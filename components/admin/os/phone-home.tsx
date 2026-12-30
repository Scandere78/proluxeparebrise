import Link from "next/link";
import { AppIcon } from "@/components/admin/os/glyph";
import { Wallpaper } from "@/components/admin/os/wallpaper";
import { SignOut } from "@/components/admin/sign-out";
import { clock } from "@/lib/admin/calendar";
import { adminLinks, type AdminLink } from "@/lib/admin/nav";
import type { Counts } from "@/lib/admin/os-counts";
import { readWeek } from "@/lib/admin/week";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const CARS_SHOWN = 3;

/** Les applis du quotidien restent sous le pouce. */
const DOCK: AdminLink["icon"][] = ["workshop", "calendar", "scan", "invoices", "stock"];
const DOCK_SIZE = 4;

export async function PhoneHome({ garage, counts }: { garage: Site; counts: Counts }) {
  const week = await readWeek(garage);
  const today = week.carsOn(week.today);
  const next = today.filter(({ status }) => status === "CONFIRME");
  const apps = adminLinks(garage).filter(({ icon }) => icon !== "home");
  const dock = apps.filter(({ icon }) => DOCK.includes(icon)).slice(0, DOCK_SIZE);
  const badges: Partial<Record<AdminLink["icon"], number>> = { calendar: counts.requests, orders: counts.orders, invoices: counts.unpaid, storage: counts.toStore };
  const show = ({ href, label, icon }: AdminLink) => {
    const badge = badges[icon] ?? 0;
    return (
      <Link key={href} href={href} className="phone-app">
        <span>
          <AppIcon name={icon} />
          {badge > 0 && (
            <b className="nav-count">
              {badge}
              <span className="sr-only"> à traiter</span>
            </b>
          )}
        </span>
        {label}
      </Link>
    );
  };

  return (
    <div className="tiles">
      <Wallpaper />
      <section aria-label="Calendrier" className="tile-calendar">
        <Link href="/admin/calendrier" className="tile-day">
          <span>{weekday.format(noon(week.today))}</span>
          <b>{Number(week.today.slice(8))}</b>
          <span>{month.format(noon(week.today))}</span>
        </Link>
        <ul className="tile-cars">
          {next.slice(0, CARS_SHOWN).map((car) => (
            <li key={car.id}>
              <Link href={`/admin/rendez-vous/${car.id}`} scroll={false}>
                <time>{clock(car.scheduledAt!)}</time>
                <b>{car.vehicle || car.customer.name}</b>
                <span>{car.service}</span>
              </Link>
            </li>
          ))}
          {next.length === 0 && <li className="tile-free">{today.length ? "Tout est fini pour aujourd'hui." : "Rien de prévu aujourd'hui."}</li>}
          {next.length > CARS_SHOWN && (
            <li className="tile-free">
              et {next.length - CARS_SHOWN} de plus
            </li>
          )}
        </ul>
        <nav aria-label="Semaine" className="tile-week">
          {week.days.map((day) => {
            const booked = week.carsOn(day).length;
            return (
              <Link key={day} href={`/admin/calendrier?jour=${day}`} aria-current={day === week.today ? "date" : undefined}>
                <span>{weekday.format(noon(day)).slice(0, 3)}</span>
                <b>{Number(day.slice(8))}</b>
                <i data-busy={booked ? "" : undefined}>
                  <span className="sr-only">{booked} rendez-vous</span>
                </i>
              </Link>
            );
          })}
        </nav>
        <div className="tile-actions">
          {garage === "PIECES" ? (
            <Link href="/admin/rangement/scan">Scanner une étagère</Link>
          ) : (
            <Link href="/admin/rendez-vous/nouveau" scroll={false}>
              Ajouter une voiture
            </Link>
          )}
          {counts.requests > 0 && (
            <Link href="/admin/rendez-vous?statut=NOUVEAU" data-waiting>
              {counts.requests} à rappeler
            </Link>
          )}
        </div>
      </section>

      <nav aria-label="Applis" className="phone-apps">
        {apps.filter((app) => !dock.includes(app)).map(show)}
      </nav>
      <p className="tiles-end">
        <Link href={SITES[garage].home}>Voir le site</Link>
        <SignOut />
      </p>
      <nav aria-label="Au quotidien" className="phone-dock">
        {dock.map(show)}
      </nav>
    </div>
  );
}
