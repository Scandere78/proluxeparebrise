import "server-only";
import { clock, spell } from "@/lib/admin/calendar";
import { stageOf, type Stage } from "@/lib/admin/stages";
import { db } from "@/lib/db";
import { formatDay, formatEuros, telHref } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";
import { isMailReady } from "@/lib/mail";
import { formatPhone } from "@/lib/validation";

export type WorkshopCar = {
  id: string;
  site: Site;
  stage: Stage;
  plate: string;
  title: string;
  service: string;
  customer: string;
  phone: string;
  tel: string;
  /** Ce qu'il faut savoir à cette étape : l'heure, la fin prévue, le montant. */
  note: string;
  late: boolean;
  /** Part du temps prévu déjà passée, de 0 à 1, pour une voiture en cours. */
  progress: number | null;
  invoice: { id: string; byMail: boolean } | null;
  /** Photos envoyées par le client. */
  photos: number;
  /** Le client a pris un créneau en ligne : il ne reste qu'à dire oui. */
  canConfirm: boolean;
};

const dayShort = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Paris" });
const MINUTE = 60_000;
/** Dans la liste entière : d'abord les voitures sur le pont, puis celles que le client vient chercher. */
const URGENCY: Stage[] = ["work", "bill", "send", "return", "wait", "call"];

/** Les voitures qui attendent un geste : celles du jour, celles en retard, et celles pas encore rendues. */
export async function readWorkshop(site: Site | undefined, { dayStart, dayEnd }: { dayStart: Date; dayEnd: Date }, now = new Date()) {
  const rows = await db.appointment.findMany({
    where: {
      site,
      OR: [
        { status: "NOUVEAU" },
        { status: "CONFIRME", OR: [{ startedAt: { not: null } }, { scheduledAt: { lt: dayEnd } }] },
        { status: "TERMINE", pickedUpAt: null },
      ],
    },
    include: {
      customer: { select: { name: true, phone: true } },
      _count: { select: { photos: { where: { byGarage: false } } } },
      invoices: {
        where: { kind: "FACTURE", creditedById: null },
        select: { id: true, number: true, totalCents: true, sentAt: true, handedAt: true, buyerEmail: true },
      },
    },
    orderBy: [{ scheduledAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
  });

  const when = (date: Date) => (date >= dayStart && date < dayEnd ? clock(date) : `${dayShort.format(date)}, ${clock(date)}`);

  return rows
    .map((row): WorkshopCar => {
      const stage = stageOf(row)!;
      const [invoice] = row.invoices;
      let note = "";
      let late = false;
      let progress: number | null = null;
      if (stage === "call") {
        late = row.scheduledAt !== null && row.scheduledAt < now;
        note = row.scheduledAt ? `${late ? "Voulait" : "Réservé"} ${when(row.scheduledAt)}` : row.preferredDate ? `Voudrait le ${formatDay(row.preferredDate)}` : `Demandé le ${dayShort.format(row.createdAt)}`;
      } else if (stage === "wait") {
        late = row.scheduledAt! < now;
        note = `${late ? "Prévue" : "Arrive"} à ${clock(row.scheduledAt!)}, ${spell(row.durationMin)}`;
        if (row.scheduledAt! < dayStart) note = `Prévue le ${dayShort.format(row.scheduledAt!)}`;
      } else if (stage === "work") {
        const end = new Date(row.startedAt!.getTime() + row.durationMin * MINUTE);
        const over = Math.floor((now.getTime() - end.getTime()) / MINUTE);
        late = over > 0;
        // Au-delà d'une journée, compter les minutes ne dit plus rien.
        note = late ? (over < 600 ? `Dépasse de ${spell(over)}` : `Commencée ${when(row.startedAt!)}`) : `Finie vers ${when(end)}`;
        progress = Math.min(1, Math.max(0, (now.getTime() - row.startedAt!.getTime()) / (row.durationMin * MINUTE)));
      } else if (stage === "bill") {
        note = row.scheduledAt && row.scheduledAt < dayStart ? `Finie le ${dayShort.format(row.scheduledAt)}` : "Travail fini";
      } else {
        note = `${invoice.number}, ${formatEuros(invoice.totalCents)}`;
      }
      return {
        id: row.id,
        site: row.site,
        stage,
        plate: row.plate,
        title: row.vehicle || row.customer.name,
        service: row.service,
        customer: row.customer.name,
        phone: formatPhone(row.customer.phone),
        tel: telHref(row.customer.phone),
        note,
        late,
        progress,
        photos: row._count.photos,
        canConfirm: stage === "call" && row.scheduledAt !== null && !late,
        // Sans adresse ou sans boîte mail reliée, l'envoi échouerait : on ouvre la facture.
        invoice: invoice ? { id: invoice.id, byMail: invoice.buyerEmail !== "" && isMailReady(row.site) } : null,
      };
    })
    .sort((a, b) => URGENCY.indexOf(a.stage) - URGENCY.indexOf(b.stage));
}
