import { Phone, Plus } from "lucide-react";
import Link from "next/link";
import { DayCars, DeskHead, MoneyWidget, noon, Widget } from "@/components/admin/home/widget";
import { Plate } from "@/components/admin/plate";
import { INVOICE_TO_COLLECT } from "@/lib/admin/list";
import { readWeek } from "@/lib/admin/week";
import { db } from "@/lib/db";
import { formatEuros, telHref } from "@/lib/format";

const SITE = "PROLUXE";
const SHOWN = 4;
const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "UTC" });
const shortDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });

/** Proluxe Pare-Brise vit au rendez-vous : la journée, les clients à rappeler, l'argent des assurances, les voitures prêtées. */
export async function ProluxeDesk() {
  const toCall = { site: SITE, status: "NOUVEAU" } as const;
  const owed = { ...INVOICE_TO_COLLECT, site: SITE } as const;
  const [week, calls, callCount, invoices, sum, loans] = await Promise.all([
    readWeek(SITE),
    db.appointment.findMany({
      where: toCall,
      orderBy: { createdAt: "asc" },
      take: SHOWN,
      select: {
        id: true, service: true, vehicle: true, contactName: true,
        customer: { select: { name: true, phone: true } },
        photos: { where: { byGarage: false }, orderBy: { createdAt: "asc" }, take: 1, select: { id: true } },
      },
    }),
    db.appointment.count({ where: toCall }),
    db.invoice.findMany({
      where: owed,
      orderBy: { issuedAt: "asc" },
      take: SHOWN,
      select: { id: true, number: true, buyerName: true, issuedAt: true, totalCents: true, depositCents: true, appointment: { select: { insurer: true } } },
    }),
    db.invoice.aggregate({ where: owed, _sum: { totalCents: true, depositCents: true } }),
    db.loanCar.findMany({
      where: { site: SITE },
      orderBy: { createdAt: "asc" },
      take: SHOWN,
      select: {
        id: true, name: true, plate: true,
        // Dehors tant que son client n'est pas revenu chercher la sienne.
        appointments: {
          where: { pickedUpAt: null, OR: [{ status: "TERMINE" }, { status: "CONFIRME", startedAt: { not: null } }] },
          take: 1,
          select: { id: true, customer: { select: { name: true } } },
        },
      },
    }),
  ]);
  const due = (sum._sum.totalCents ?? 0) - (sum._sum.depositCents ?? 0);

  return (
    <div className="desk-home">
      <DeskHead site={SITE}>
        <Link href="/admin/factures/nouvelle" className="btn btn-line">
          Nouvelle facture
        </Link>
        <Link href="/admin/rendez-vous/nouveau" scroll={false} className="btn btn-action">
          <Plus aria-hidden className="size-5" />
          Ajouter une voiture
        </Link>
      </DeskHead>

      <Widget name="day" className="col-span-8" title="Aujourd'hui" href="/admin/jour" more="Atelier">
        <DayCars site={SITE} max={SHOWN} empty="Aucun pare-brise prévu aujourd'hui." />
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
      <MoneyWidget site={SITE} className="col-span-4" />

      <Widget name="calls" className="col-span-5" title={callCount > SHOWN ? `À rappeler, ${callCount} clients` : "À rappeler"} href="/admin/rendez-vous?statut=NOUVEAU" more="Toutes les demandes">
        <ul className="widget-list">
          {calls.map(({ id, service, vehicle, contactName, customer, photos }) => (
            <li key={id} className="part-line">
              {photos[0] && (
                <span className="thumb">
                  {/* Photo privée du client : le service d'images de Next n'y a pas accès. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/admin/photos/${photos[0].id}`} alt="Photo du dégât" className="size-full object-cover" />
                </span>
              )}
              <Link href={`/admin/rendez-vous/${id}`} scroll={false}>
                <b>{contactName || customer.name}</b>
                {[service, vehicle].filter(Boolean).join(", ")}
              </Link>
              <a href={telHref(customer.phone)} aria-label={`Appeler ${contactName || customer.name}`} className="act act-call">
                <Phone aria-hidden className="size-[18px]" />
              </a>
            </li>
          ))}
          {calls.length === 0 && <li className="widget-empty">Personne n&apos;attend votre appel.</li>}
        </ul>
      </Widget>

      <Widget name="due" className="col-span-4" title={due > 0 ? `${formatEuros(due)} à encaisser` : "À encaisser"} href="/admin/factures?statut=encaisser" more="Toutes">
        <ul className="widget-list">
          {invoices.map((invoice) => (
            <li key={invoice.id}>
              <Link href={`/admin/factures/${invoice.id}`} className="bill-line">
                <span>
                  <b>{invoice.buyerName}</b>
                  {[invoice.appointment?.insurer, `depuis le ${shortDay.format(invoice.issuedAt)}`].filter(Boolean).join(", ")}
                </span>
                <span>
                  <b>{formatEuros(invoice.totalCents - invoice.depositCents)}</b>
                </span>
              </Link>
            </li>
          ))}
          {invoices.length === 0 && <li className="widget-empty">Toutes vos factures sont payées.</li>}
        </ul>
      </Widget>

      <Widget name="loans" className="col-span-3" title="Voitures de prêt" href="/admin/reglages?site=PROLUXE" more="Gérer">
        <ul className="widget-list">
          {loans.map(({ id, name, plate, appointments: [out] }) => (
            <li key={id} className="loan-line">
              <span>
                <b>{name}</b>
                {out ? (
                  <Link href={`/admin/rendez-vous/${out.id}`} scroll={false} className="link">
                    Chez {out.customer.name}
                  </Link>
                ) : (
                  "Au garage"
                )}
              </span>
              <Plate value={plate} />
            </li>
          ))}
          {loans.length === 0 && (
            <li className="widget-empty">
              Aucune voiture enregistrée.{" "}
              <Link href="/admin/reglages" className="link">
                Ajoutez-la dans Réglages
              </Link>
            </li>
          )}
        </ul>
      </Widget>
    </div>
  );
}
