"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { after } from "next/server";
import type { FormResult } from "@/app/actions/public";
import { holdSlot, minutesFor, readOpenDays, SlotTakenError } from "@/lib/booking";
import { CATALOG_TAG } from "@/lib/catalog";
import { db } from "@/lib/db";
import type { Appointment, Prisma } from "@/lib/generated/prisma/client";
import { dropTakenLoan } from "@/lib/loans";
import { spokenDate, stamp, tellAppointment, tellGarage, tellGarageOfRequest, tellOrder } from "@/lib/notify";
import { OrderError, setOrderStatus } from "@/lib/orders";
import { abandonCheckout, settleSession } from "@/lib/payments";
import { allowEmail, allowVisitor } from "@/lib/rate-limit";
import { getStripe } from "@/lib/stripe";
import { canWithdraw } from "@/lib/terms";
import { fieldErrors, tokenSchema, withdrawalSchema } from "@/lib/validation";

type Answer = { ok: boolean; message: string; goTo?: string };

const SLOW_DOWN: Answer = { ok: false, message: "Trop d'essais en peu de temps. Réessayez dans quelques minutes." };
const CHANGED: Answer = { ok: false, message: "L'atelier vient de modifier ce rendez-vous. Rechargez la page." };
const LOST: Answer = { ok: false, message: "Ça n'a pas abouti. Réessayez, ou appelez l'atelier." };

const mayAct = () => allowVisitor("suivi", 40, 600);

/** Une voiture déjà à l'atelier ne se déplace plus depuis le site. */
const OPEN = { status: { in: ["NOUVEAU", "CONFIRME"] }, startedAt: null } satisfies Prisma.AppointmentWhereInput;

/** Un travail à deviser se fixe d'abord avec l'atelier : sa durée n'est pas connue. */
const canPick = (a: Appointment) => a.scheduledAt !== null || minutesFor(a.site, a.service) !== undefined;

export async function readSlots(token: string) {
  if (!tokenSchema.safeParse(token).success || !(await mayAct())) return [];
  const a = await db.appointment.findFirst({ where: { token, ...OPEN } });
  return a && canPick(a) ? readOpenDays(a.site, a.durationMin, a.id) : [];
}

export async function changeSlot(token: string, slot: string): Promise<Answer> {
  if (!tokenSchema.safeParse(token).success || typeof slot !== "string") return LOST;
  if (!(await mayAct())) return SLOW_DOWN;
  const a = await db.appointment.findFirst({ where: { token, ...OPEN } });
  if (!a || !canPick(a)) return CHANGED;
  let moved = 0;
  try {
    await holdSlot(
      a.site,
      slot,
      a.durationMin,
      async (tx, scheduledAt) => {
        // L'atelier confirme de nouveau : il a peut-être commandé un vitrage pour l'ancienne date.
        const { count } = await tx.appointment.updateMany({
          where: { id: a.id, updatedAt: a.updatedAt, ...OPEN },
          data: { scheduledAt, status: "NOUVEAU", toldFor: null, remindedFor: null },
        });
        moved = count;
      },
      a.id,
    );
  } catch (error) {
    if (error instanceof SlotTakenError) return { ok: false, message: "Ce créneau vient d'être pris. Choisissez-en un autre." };
    console.error("Rendez-vous non déplacé", error);
    return LOST;
  }
  if (!moved) return CHANGED;
  await dropTakenLoan(a.id);
  after(() => tellGarageOfRequest(a.id));
  revalidatePath("/admin", "layout");
  return { ok: true, message: "C'est noté. L'atelier vous confirme ce nouvel horaire." };
}

export async function cancelMine(token: string): Promise<Answer> {
  if (!tokenSchema.safeParse(token).success) return LOST;
  if (!(await mayAct())) return SLOW_DOWN;
  const a = await db.appointment.findFirst({ where: { token, ...OPEN } });
  if (!a) return CHANGED;
  const { count } = await db.appointment.updateMany({ where: { id: a.id, updatedAt: a.updatedAt, ...OPEN }, data: { status: "ANNULE" } });
  if (!count) return CHANGED;
  after(() =>
    Promise.allSettled([
      tellAppointment(a.id, "cancelled"),
      tellGarage(a.site, `Annulé par le client : ${a.contactName}`, [a.service, a.scheduledAt ? spokenDate(a.scheduledAt) : "Sans date"], `/admin/rendez-vous/${a.id}`),
    ]),
  );
  revalidatePath("/admin", "layout");
  return { ok: true, message: a.site === "PIECES" ? "Votre demande est annulée." : "Votre rendez-vous est annulé." };
}

const findOrder = (token: string) => db.order.findUnique({ where: { token } });

/** Retourne à la page de Stripe tant qu'elle est encore ouverte. */
export async function resumePayment(token: string): Promise<Answer> {
  if (!tokenSchema.safeParse(token).success) return LOST;
  if (!(await mayAct())) return SLOW_DOWN;
  const order = await findOrder(token);
  if (order?.status !== "PAIEMENT" || !order.stripeSessionId) return { ok: false, message: "Ce paiement n'est plus en attente. Rechargez la page." };
  try {
    const { url } = await getStripe().checkout.sessions.retrieve(order.stripeSessionId);
    if (url) return { ok: true, message: "", goTo: url };
    // Page fermée : déjà payée, ou trop tard. On demande à Stripe avant de répondre.
    await settleSession(order.stripeSessionId);
    return (await findOrder(token))?.paidAt
      ? { ok: true, message: "Votre paiement est déjà passé." }
      : { ok: false, message: "Le délai de paiement est passé. Refaites une commande." };
  } catch (error) {
    console.error("Page de paiement introuvable", error);
    return LOST;
  }
}

/** Annule ce qui n'est pas payé. Une commande payée passe par la rétractation. */
export async function cancelOrder(token: string): Promise<Answer> {
  if (!tokenSchema.safeParse(token).success) return LOST;
  if (!(await mayAct())) return SLOW_DOWN;
  const order = await findOrder(token);
  if (!order) return LOST;
  try {
    if (order.status === "PAIEMENT") {
      if (!order.stripeSessionId) return LOST;
      await abandonCheckout(order.stripeSessionId);
      const now = await findOrder(token);
      if (now?.paidAt) return { ok: false, message: "Votre paiement venait de passer. Rechargez la page." };
      if (now?.status !== "ANNULEE") return LOST;
    } else if (order.status === "NOUVELLE" || order.status === "PRETE") {
      await setOrderStatus(order.id, "ANNULEE", order.status);
      after(() => tellGarage("CENTRALE", `Réservation n° ${order.number} annulée par le client`, [order.contactName], `/admin/commandes?numero=${order.number}`));
    } else return { ok: false, message: "Cette commande ne peut plus s'annuler ici. Appelez l'atelier." };
  } catch (error) {
    if (error instanceof OrderError) return { ok: false, message: error.message };
    console.error("Commande non annulée", error);
    return LOST;
  }
  revalidateTag(CATALOG_TAG);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "C'est annulé." };
}

const UNKNOWN = "Aucune commande payée en ligne ne correspond à ce numéro et à cet e-mail, ou le délai est passé. Vérifiez votre mail de confirmation, ou appelez l'atelier.";

/** Rétractation en ligne (L221-21 et D221-5). La déclaration s'enregistre d'abord, l'accusé part ensuite. */
export async function withdraw(_: FormResult, form: FormData): Promise<FormResult> {
  if (form.get("site_web")) return { status: "sent" };
  const parsed = withdrawalSchema.safeParse(Object.fromEntries(["name", "number", "email", "message"].map((name) => [name, String(form.get(name) ?? "")])));
  if (!parsed.success) return { status: "error", message: "Vérifiez les champs signalés.", errors: fieldErrors(parsed.error) };
  if (!(await allowVisitor("retractation", 8, 600))) return { status: "error", message: SLOW_DOWN.message };
  const { name, number, email, message } = parsed.data;
  // Les numéros se suivent : sans cette limite, on pourrait les essayer un par un avec l'e-mail d'un autre.
  if (!(await allowEmail("retractation", email, 20, 86_400))) return { status: "error", message: SLOW_DOWN.message };
  const order = await db.order.findUnique({ where: { number } });
  // Même réponse dans tous les cas : un inconnu n'apprend pas qu'un numéro existe.
  if (!order || order.contactEmail.toLowerCase() !== email.toLowerCase() || !canWithdraw(order)) return { status: "error", message: UNKNOWN };
  const withdrawnAt = new Date();
  const withdrawalText = [order.withdrawalText, `${name} renonce à la commande n° ${number}, payée en ligne à La Centrale des Pneus. Déclaration reçue le ${stamp(withdrawnAt)}.`, message]
    .filter(Boolean)
    .join("\n");
  const { count } = await db.order.updateMany({ where: { id: order.id, withdrawalDue: false }, data: { withdrawnAt, withdrawalText, withdrawalDue: true } });
  if (!count) return { status: "error", message: UNKNOWN };
  after(() => tellOrder(order.id, "withdrawn"));
  revalidatePath("/admin", "layout");
  // Pas de lien vers la commande ici : il part à l'adresse enregistrée, avec l'accusé.
  return { status: "sent" };
}
