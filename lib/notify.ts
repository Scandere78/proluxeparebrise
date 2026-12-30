import "server-only";
import { clock } from "@/lib/admin/calendar";
import { db } from "@/lib/db";
import { formatEuros } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";
import { letter } from "@/lib/letter";
import { isMailReady, sendMail } from "@/lib/mail";
import { getSettings } from "@/lib/settings";
import { readTerms } from "@/lib/terms-text";
import { SITE_URL } from "@/lib/site-url";
import { orderPath, SITES, trackingPath } from "@/lib/sites";

const day = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
/** « mardi 12 janvier à 10 h 30 » */
export const spokenDate = (date: Date) => `${day.format(date)} à ${clock(date)}`;

type Sent = { ok: boolean; message: string };
type Content = Omit<Parameters<typeof letter>[0], "site"> & { attachments?: { filename: string; content: string }[] };

/** Un mail qui ne part pas ne doit jamais faire échouer une réservation : l'erreur se note et se rend. */
async function deliver(site: Site, to: string, subject: string, { attachments, ...content }: Content): Promise<Sent> {
  if (!to) return { ok: false, message: "Ce client n'a pas laissé d'e-mail." };
  if (!isMailReady(site)) return { ok: false, message: `La boîte mail de ${SITES[site].name} n'est pas encore reliée.` };
  try {
    await sendMail(site, { to, subject, attachments, ...letter({ site, ...content }) });
    return { ok: true, message: `Message envoyé à ${to}` };
  } catch (error) {
    console.error(`Mail « ${subject} » non parti`, error instanceof Error ? error.message : error);
    return { ok: false, message: "Le mail n'est pas parti. Réessayez dans un instant." };
  }
}

export type AppointmentNews = "asked" | "date" | "reminder" | "ready" | "review" | "cancelled";

export async function tellAppointment(id: string, news: AppointmentNews): Promise<Sent> {
  const a = await db.appointment.findUnique({ where: { id }, include: { customer: true } });
  if (!a) return { ok: false, message: "Ce rendez-vous n'existe plus." };
  const settings = await getSettings(a.site);
  const garage = SITES[a.site].name;
  const isPart = a.site === "PIECES";
  const to = a.contactEmail || a.customer.email;
  const hello = `Bonjour ${a.contactName || a.customer.name},`;
  const car = a.plate || a.vehicle ? ` pour ${[a.vehicle, a.plate].filter(Boolean).join(", ")}` : "";
  const place = `${settings.addressLine}, ${settings.city}. Téléphone : ${settings.phone}.`;
  const button = { label: isPart ? "Suivre ma demande" : "Suivre mon rendez-vous", url: `${SITE_URL}${trackingPath(a.site, a.token)}` };
  const when = a.scheduledAt ? spokenDate(a.scheduledAt) : "";

  switch (news) {
    case "asked":
      return deliver(a.site, to, `Votre demande est arrivée, ${garage}`, {
        hello,
        lines: [
          `Nous avons bien reçu votre demande : ${a.service}${car}.`,
          when ? `Nous vous gardons ${when}. L'atelier vous confirme ce rendez-vous.` : isPart
              ? `On cherche la pièce, puis on ${a.byWriting ? "vous écrit" : "vous rappelle"} avec un prix.`
              : `L'atelier ${a.byWriting ? "vous écrit" : "vous rappelle"} pour fixer un horaire et un prix.`,
        ],
        button,
        end: [place],
      });
    case "date": {
      if (!a.scheduledAt || a.status !== "CONFIRME") return { ok: false, message: "Ce rendez-vous n'est pas confirmé." };
      const sent = await deliver(a.site, to, `Rendez-vous confirmé, ${when}`, {
        hello,
        lines: [`Votre rendez-vous est confirmé : ${when}, ${a.service}${car}.`, "Un empêchement ? Vous pouvez le déplacer depuis la page de suivi."],
        button,
        end: [place],
      });
      if (sent.ok) await db.appointment.updateMany({ where: { id, scheduledAt: a.scheduledAt }, data: { toldFor: a.scheduledAt } });
      return sent;
    }
    case "reminder":
      return deliver(a.site, to, `Rappel : rendez-vous ${when}`, {
        hello,
        lines: [`On vous attend ${when}, ${a.service}${car}.`, isPart ? "Apportez l'ancienne pièce si vous l'avez." : "Pensez à la carte grise et, pour un vitrage, à votre attestation d'assurance."],
        button,
        end: [place],
      });
    case "ready": {
      const sent = await deliver(a.site, to, isPart ? "Votre pièce est prête" : "Votre voiture est prête", {
        hello,
        lines: [isPart ? "Votre pièce vous attend. Vous pouvez venir la chercher." : `Le travail est terminé${car}. Vous pouvez venir la chercher.`],
        button,
        end: [place],
      });
      if (sent.ok) await db.appointment.update({ where: { id }, data: { readyToldAt: new Date() } });
      return sent;
    }
    case "review": {
      if (!settings.googleUrl) return { ok: false, message: "Ajoutez d'abord le lien de la fiche Google dans les réglages." };
      const sent = await deliver(a.site, to, `Votre passage chez ${garage}`, {
        hello,
        lines: [`${isPart ? "Merci de votre achat" : "Merci de nous avoir confié votre voiture"}. Votre avis aide les prochains clients, et nous aide à faire mieux.`],
        button: { label: "Donner mon avis", url: settings.googleUrl },
        end: ["C'est le seul message que vous recevrez à ce sujet."],
      });
      if (sent.ok) await db.appointment.update({ where: { id }, data: { reviewAskedAt: new Date() } });
      return sent;
    }
    case "cancelled":
      return deliver(a.site, to, isPart ? "Votre demande est annulée" : "Votre rendez-vous est annulé", {
        hello,
        lines: [isPart ? "Votre demande de pièce est annulée." : `Votre rendez-vous${when ? ` du ${when}` : ""} est annulé.`, `${isPart ? "Pour en refaire une" : "Pour en reprendre un"} : ${SITE_URL}${SITES[a.site].booking}`],
        end: [place],
      });
  }
}

/** Prévient l'atelier dans sa propre boîte. */
export async function tellGarage(site: Site, subject: string, lines: string[], path: string) {
  const { email } = await getSettings(site);
  return deliver(site, email, subject, { hello: subject, lines, button: { label: "Ouvrir dans le back-office", url: `${SITE_URL}${path}` } });
}

export async function tellGarageOfRequest(id: string) {
  const a = await db.appointment.findUniqueOrThrow({ where: { id }, include: { customer: true } });
  const wishes = [a.byWriting && "Préfère un message à un appel.", a.loanWanted && "Demande une voiture de prêt."].filter((line) => line !== false);
  await tellGarage(
    a.site,
    a.scheduledAt ? `À confirmer : ${spokenDate(a.scheduledAt)}` : `À rappeler : ${a.contactName}`,
    [`${a.contactName}, ${a.customer.phone.replace("+33", "0")}`, [a.service, a.vehicle, a.plate].filter(Boolean).join(", "), ...wishes, a.message].filter(Boolean),
    `/admin/rendez-vous/${id}`,
  );
}

export type OrderNews = "placed" | "ready" | "refunded" | "withdrawn" | "cancelled";

/** `cents` : somme rendue. `again` : second essai, l'atelier est déjà au courant. */
export async function tellOrder(id: string, news: OrderNews, { cents, again }: { cents?: number; again?: boolean } = {}): Promise<Sent> {
  const order = await db.order.findUniqueOrThrow({ where: { id }, include: { items: true, customer: true } });
  const { phone, addressLine, city } = await getSettings("CENTRALE");
  const to = order.contactEmail || order.customer.email;
  const hello = `Bonjour ${order.contactName || order.customer.name},`;
  const paid = order.paidAt !== null;
  const list = order.items.map((item) => `${item.quantity} × ${item.name}, ${formatEuros(item.unitCents * item.quantity)}`).join("\n");
  const button = { label: "Suivre ma commande", url: `${SITE_URL}${orderPath(order.token)}` };
  const place = `${addressLine}, ${city}. Téléphone : ${phone}.`;
  const admin = `/admin/commandes?numero=${order.number}`;

  switch (news) {
    case "placed": {
      // La loi veut les conditions sur un support que le client garde : un lien ne suffit pas.
      const terms = paid ? (await readTerms()).map(({ title, paragraphs }) => [title.toUpperCase(), ...paragraphs].join("\n\n")).join("\n\n\n") : "";
      const [sent] = await Promise.all([
        deliver("CENTRALE", to, `${paid ? "Commande" : "Réservation"} n° ${order.number}`, {
          hello,
          lines: [
            paid ? `Votre paiement est reçu. Votre commande n° ${order.number} :` : `Votre réservation n° ${order.number} :`,
            list,
            `Total : ${formatEuros(order.totalCents)} TTC, ${paid ? "payé par carte" : "à régler à l'atelier"}.`,
            "Nous vous prévenons dès que c'est prêt.",
          ],
          button,
          end: [
            place,
            ...(paid
              ? [`Vous pouvez renoncer à cette commande jusqu'à quatorze jours après le retrait, depuis la page de suivi. Les conditions de vente sont jointes à ce message.`]
              : []),
          ],
          attachments: terms ? [{ filename: "conditions-de-vente.txt", content: terms }] : undefined,
        }),
        !again && tellGarage("CENTRALE", `${paid ? "Commande payée" : "Réservation"} n° ${order.number}, ${formatEuros(order.totalCents)}`, [
          `${order.contactName}, ${order.customer.phone.replace("+33", "0")}`, list, ...(order.withFitting ? ["Montage demandé."] : []), ...(order.message ? [order.message] : []),
        ], admin),
      ]);
      if (sent.ok) await db.order.update({ where: { id }, data: { confirmedAt: new Date() } });
      return sent;
    }
    case "cancelled":
      return deliver("CENTRALE", to, `Réservation n° ${order.number} annulée`, {
        hello,
        lines: ["L'atelier a annulé votre réservation :", list, "Rien ne vous a été débité. Une question ? Appelez-nous."],
        end: [place],
      });
    case "ready":
      return deliver("CENTRALE", to, `Commande n° ${order.number} prête`, {
        hello,
        lines: ["Votre commande vous attend à l'atelier :", list, paid ? "Elle est déjà payée." : `À régler sur place : ${formatEuros(order.totalCents)}.`],
        button,
        end: [place],
      });
    case "refunded":
      return deliver("CENTRALE", to, `Remboursement, commande n° ${order.number}`, {
        hello,
        lines: [`Nous avons remboursé ${formatEuros(cents ?? order.refundedCents)} sur la carte utilisée. La somme arrive sous quelques jours, selon votre banque.`],
        end: [place],
      });
    case "withdrawn": {
      const [sent] = await Promise.all([
        deliver("CENTRALE", to, `Accusé de réception de votre rétractation, commande n° ${order.number}`, {
          hello,
          lines: [`Nous avons bien reçu votre rétractation le ${stamp(order.withdrawnAt!)}. En voici le contenu :`, order.withdrawalText,
            "Rapportez les articles à l'atelier s'ils sont déjà chez vous. Le remboursement se fait sur la carte utilisée."],
          button,
          end: [place],
        }),
        tellGarage("CENTRALE", `Rétractation, commande n° ${order.number}`, [order.withdrawalText, "Remboursement à faire sous quatorze jours."], admin),
      ]);
      return sent;
    }
  }
}

const precise = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "medium", timeZone: "Europe/Paris" });
export const stamp = (date: Date) => precise.format(date);
