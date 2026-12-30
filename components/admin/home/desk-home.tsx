import { Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { RevenueChart } from "@/components/admin/home/revenue-chart";
import { GarageLogo, Plate } from "@/components/admin/plate";
import { StockInput } from "@/components/admin/stock-input";
import { clock } from "@/lib/admin/calendar";
import type { Counts } from "@/lib/admin/os-counts";
import { monthlyRevenue } from "@/lib/admin/revenue";
import { readWeek } from "@/lib/admin/week";
import { spotCode } from "@/lib/barcode";
import { db } from "@/lib/db";
import { formatEuros } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";

const long = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
const issued = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const CARS_SHOWN = 5;
const LINES_SHOWN = 4;

/** L'accueil de l'ordinateur : la journée, l'argent, ce qui attend, le stock. */
export async function DeskHome({ garage, counts }: { garage: Site | null; counts: Counts }) {
  const site = garage ?? undefined;
  const sells = garage !== "PROLUXE";
  const [week, revenue, invoices, parts] = await Promise.all([
    readWeek(garage),
    monthlyRevenue(site),
    db.invoice.findMany({
      where: { site, kind: "FACTURE" },
      orderBy: [{ issuedAt: "desc" }, { number: "desc" }],
      take: LINES_SHOWN,
      select: { id: true, site: true, number: true, buyerName: true, issuedAt: true, totalCents: true, paidAt: true, creditedById: true },
    }),
    sells
      ? db.product.findMany({
          where: { category: { site } },
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          take: LINES_SHOWN,
          select: {
            id: true, name: true, brand: true, reference: true, barcode: true, stock: true,
            spot: { select: { cabinet: true, shelf: true } },
            images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
          },
        })
      : [],
  ]);
  const today = week.carsOn(week.today);
  // Une voiture terminée laisse sa place à celles qui restent.
  const cars = [...today.filter(({ status }) => status === "CONFIRME"), ...today.filter(({ status }) => status === "TERMINE")];
  const work = [
    { label: "Clients à rappeler", value: counts.requests, href: "/admin/rendez-vous?statut=NOUVEAU" },
    ...(!garage || garage === "CENTRALE" ? [{ label: "Commandes à préparer", value: counts.newOrders, href: "/admin/commandes?statut=NOUVELLE" }] : []),
    ...(counts.refunds && garage !== "PROLUXE" && garage !== "PIECES" ? [{ label: "Commandes à rembourser", value: counts.refunds, href: "/admin/commandes?statut=rembourser" }] : []),
    { label: "Factures à encaisser", value: counts.unpaid, href: "/admin/factures?statut=encaisser" },
    ...(sells
      ? [
          { label: "Articles à ranger", value: counts.toStore, href: "/admin/produits?statut=ranger" },
          { label: "Stock bas", value: counts.low, href: "/admin/produits?statut=bas&tri=stock" },
        ]
      : []),
  ];
  const nameOf = (value: string) => month.format(noon(`${value}-15`));

  return (
    <div className="desk-home" data-garage={garage ?? undefined}>
      <header>
        <h1>{long.format(noon(week.today))}</h1>
        {sells && (
          <Link href="/admin/rangement/scan" className="btn btn-line max-xl:hidden">
            Scanner une rangée
          </Link>
        )}
        <Link href="/admin/factures/nouvelle" className="btn btn-line">
          Nouvelle facture
        </Link>
        <Link href="/admin/rendez-vous/nouveau" scroll={false} className="btn btn-action">
          <Plus aria-hidden className="size-5" />
          Ajouter une voiture
        </Link>
      </header>

      <Widget name="day" title="Aujourd'hui" href={garage === "PIECES" ? "/admin/calendrier" : "/admin/jour"} more={garage === "PIECES" ? "Calendrier" : "Atelier"}>
        <ul className="widget-list">
          {cars.slice(0, CARS_SHOWN).map((car) => (
            <li key={car.id}>
              <Link href={`/admin/rendez-vous/${car.id}`} scroll={false} data-done={car.status === "TERMINE" ? "" : undefined} className="day-car">
                <time>{clock(car.scheduledAt!)}</time>
                <span>
                  <b>{car.vehicle || car.customer.name}</b>
                  {car.service}
                </span>
                <Plate value={car.plate} />
                {!garage && <GarageLogo site={car.site} />}
                <em>{car.status === "TERMINE" ? "Terminée" : car.startedAt ? "En cours" : "Attendue"}</em>
              </Link>
            </li>
          ))}
          {cars.length === 0 && <li className="widget-empty">Aucune voiture prévue aujourd&apos;hui.</li>}
        </ul>
        {cars.length > CARS_SHOWN && (
          <Link href={garage === "PIECES" ? "/admin/calendrier" : "/admin/jour"} className="widget-rest">
            Voir les {cars.length} voitures
          </Link>
        )}
        <nav aria-label="Semaine" className="widget-week">
          {week.days.map((day) => {
            const booked = week.carsOn(day).length;
            return (
              <Link key={day} href={`/admin/calendrier?jour=${day}`} aria-current={day === week.today ? "date" : undefined}>
                {weekday.format(noon(day))}
                <b>{Number(day.slice(8))}</b>
                <span>{booked ? `${booked} ${booked > 1 ? "voitures" : "voiture"}` : "Libre"}</span>
              </Link>
            );
          })}
        </nav>
      </Widget>

      <div className="widget" data-widget="money">
        <RevenueChart current={revenue.current} previous={revenue.previous} days={revenue.days} monthLabel={nameOf(revenue.month)} previousLabel={nameOf(revenue.lastMonth)} />
      </div>

      <Widget name="work" title="À faire">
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
      </Widget>

      <Widget name="bills" title="Dernières factures" href="/admin/factures" more="Toutes">
        <ul className="widget-list">
          {invoices.map((invoice) => (
            <li key={invoice.id}>
              <Link href={`/admin/factures/${invoice.id}`} className="bill-line">
                {!garage && <GarageLogo site={invoice.site} />}
                <span>
                  <b>{invoice.buyerName}</b>
                  {invoice.number}, {issued.format(invoice.issuedAt)}
                </span>
                <span>
                  <b>{formatEuros(invoice.totalCents)}</b>
                  {invoice.creditedById ? "Annulée" : invoice.paidAt ? "Payée" : "À encaisser"}
                </span>
              </Link>
            </li>
          ))}
          {invoices.length === 0 && <li className="widget-empty">Aucune facture pour le moment.</li>}
        </ul>
      </Widget>

      {sells && (
        <Widget name="stock" title="Dernières entrées" href={garage === "PIECES" ? "/admin/stock" : "/admin/produits"} more="Tout voir">
          <ul className="widget-list">
            {parts.map((part) => {
              const name = [part.brand, part.name].filter(Boolean).join(" ");
              return (
                <li key={part.id} className="part-line">
                  <span className="thumb">{part.images[0] && <Image src={`/media/${part.images[0].id}`} alt="" fill sizes="40px" className="object-cover" />}</span>
                  <Link href={`/admin/produits/${part.id}`}>
                    <b>{name}</b>
                    {[part.spot && `Étagère ${spotCode(part.spot)}`, part.reference ?? part.barcode].filter(Boolean).join(", ")}
                  </Link>
                  <StockInput key={part.stock} id={part.id} stock={part.stock} name={name} />
                </li>
              );
            })}
            {parts.length === 0 && <li className="widget-empty">Aucun article. Scannez une première rangée.</li>}
          </ul>
        </Widget>
      )}
    </div>
  );
}

function Widget({ name, title, href, more, children }: { name: string; title: string; href?: string; more?: string; children: ReactNode }) {
  return (
    <section aria-label={title} data-widget={name} className="widget">
      <div className="widget-head">
        <h2>{title}</h2>
        {href && <Link href={href}>{more}</Link>}
      </div>
      {children}
    </section>
  );
}
