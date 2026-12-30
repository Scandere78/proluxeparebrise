"use server";

import { revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import type { AdminResult } from "@/app/actions/admin";
import { GARAGE_COOKIE } from "@/lib/admin/garage";
import { refresh } from "@/lib/admin/refresh";
import { requireAdmin } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/catalog";
import { db } from "@/lib/db";
import { tellAppointment, tellOrder, type AppointmentNews } from "@/lib/notify";
import { dropTakenLoan, loanTakenBy } from "@/lib/loans";
import { OrderError, setOrderStatus } from "@/lib/orders";
import { fromParisInput } from "@/lib/paris-time";
import { refundOrder } from "@/lib/payments";
import { normalizePlate, siteSchema } from "@/lib/validation";

const YEAR = 60 * 60 * 24 * 365;

/** Les deux garages, ou un seul : le choix suit la personne d'un écran à l'autre. */
export async function chooseGarage(site: string | null) {
  await requireAdmin();
  const store = await cookies();
  if (!site) store.delete(GARAGE_COOKIE);
  else {
    store.set(GARAGE_COOKIE, siteSchema.parse(site), {
      path: "/",
      maxAge: YEAR,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
  }
  refresh();
}

/** Une voiture à une place de l'agenda, ou hors de l'agenda tant qu'elle attend une réponse. */
const spot = z
  .object({
    status: z.enum(["NOUVEAU", "CONFIRME"]),
    at: z.string().nullable(),
    durationMin: z.number().int().min(15).max(600),
  })
  .transform((value, ctx) => {
    const scheduledAt = value.at === null ? null : fromParisInput(value.at);
    if ((value.at !== null && !scheduledAt) || (value.status === "CONFIRME" && !scheduledAt)) {
      ctx.addIssue({ code: "custom", message: "Horaire illisible" });
      return z.NEVER;
    }
    return { status: value.status, durationMin: value.durationMin, scheduledAt };
  });
const moveSchema = z.object({ id: z.string().min(1).max(40), seen: spot, next: spot, waiting: z.literal(true).optional() });

/** Voiture glissée dans l'agenda. `seen` est ce que montrait l'écran : si quelqu'un l'a bougée, rien n'est écrasé. */
export async function moveAppointment(input: z.input<typeof moveSchema>): Promise<AdminResult> {
  await requireAdmin();
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Horaire illisible, rien n'a bougé." };
  const { id, seen, next, waiting } = parsed.data;
  // Reportée ou redevenue une demande, la voiture n'est plus à l'atelier.
  const away = next.status === "NOUVEAU" || (next.scheduledAt! > new Date() && next.scheduledAt!.getTime() !== seen.scheduledAt?.getTime());
  const { count } = await db.appointment.updateMany({
    where: { id, ...seen, ...(waiting && { startedAt: null }) },
    data: { ...next, ...(away && { startedAt: null }) },
  });
  const loan = count ? await dropTakenLoan(id) : "";
  refresh();
  return count
    ? { ok: true, message: `Agenda à jour.${loan}` }
    : { ok: false, message: "Ce rendez-vous a changé entre-temps, rien n'a bougé." };
}

/** Commande prête en un clic depuis l'accueil, et son retour en arrière. */
export async function setOrderReady(id: string, ready: boolean): Promise<AdminResult> {
  await requireAdmin();
  try {
    await setOrderStatus(id, ready ? "PRETE" : "NOUVELLE", ready ? "NOUVELLE" : "PRETE");
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    refresh();
    return { ok: false, message: error.message };
  }
  refresh();
  if (!ready) return { ok: true, message: "Commande remise à préparer" };
  return { ok: true, message: `Commande prête. ${(await tellOrder(id, "ready")).message}` };
}

/** Rend l'argent au client. Pas de retour en arrière possible : l'écran demande une confirmation avant. */
export async function refund(id: string, cents: number, seen: number): Promise<AdminResult> {
  await requireAdmin();
  try {
    await refundOrder(z.string().max(40).parse(id), z.number().int().positive().parse(cents), z.number().int().min(0).parse(seen));
  } catch (error) {
    refresh();
    if (error instanceof OrderError) return { ok: false, message: error.message };
    console.error("Remboursement impossible", error);
    return { ok: false, message: "Stripe n'a pas répondu. Vérifiez dans son tableau de bord avant de recommencer." };
  }
  revalidateTag(CATALOG_TAG);
  refresh();
  return { ok: true, message: "Client remboursé" };
}

/** Dit oui au créneau pris en ligne, et prévient le client. */
export async function confirmRequest(id: string): Promise<AdminResult> {
  await requireAdmin();
  const { count } = await db.appointment.updateMany({
    where: { id, status: "NOUVEAU", scheduledAt: { gt: new Date() } },
    data: { status: "CONFIRME" },
  });
  refresh();
  if (!count) return { ok: false, message: "Cette demande a changé, ou son heure est passée. Ouvrez la fiche." };
  const sent = await tellAppointment(id, "date");
  return { ok: true, message: `Confirmé. ${sent.message}` };
}

const newsSchema = z.enum(["date", "ready", "review"] satisfies AppointmentNews[]);

/** Écrit au client à la demande de l'atelier : horaire, voiture prête, ou avis Google. */
export async function writeToCustomer(id: string, news: "date" | "ready" | "review"): Promise<AdminResult> {
  await requireAdmin();
  const sent = await tellAppointment(z.string().max(40).parse(id), newsSchema.parse(news));
  refresh();
  return sent;
}

const loanCarSchema = z.object({ name: z.string().trim().min(2, "Donnez-lui un nom").max(60), plate: z.string().max(20).transform(normalizePlate) });

export async function saveLoanCar(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const parsed = loanCarSchema.safeParse({ name: String(form.get("loanName") ?? ""), plate: String(form.get("loanPlate") ?? "") });
  if (!parsed.success) return { ok: false, message: "Vérifiez le nom de la voiture.", errors: { loanName: "Donnez-lui un nom" } };
  await db.loanCar.create({ data: { ...parsed.data, site: siteSchema.parse(form.get("site")) } });
  refresh();
  return { ok: true, message: "Voiture de prêt ajoutée" };
}

export async function deleteLoanCar(id: string): Promise<AdminResult> {
  await requireAdmin();
  const lent = await db.appointment.count({ where: { loanCarId: id, OR: [{ status: { in: ["NOUVEAU", "CONFIRME"] } }, { status: "TERMINE", pickedUpAt: null }] } });
  if (lent) return { ok: false, message: "Elle est prévue pour un rendez-vous. Retirez-la d'abord de cette fiche." };
  await db.loanCar.deleteMany({ where: { id } });
  refresh();
  return { ok: true, message: "Voiture de prêt retirée" };
}

/** Prête une voiture à un client, ou la reprend. Elle ne peut pas servir à deux clients le même jour. */
export async function lendCar(id: string, loanCarId: string | null): Promise<AdminResult> {
  await requireAdmin();
  const result = await db.$transaction(async (tx) => {
    if (loanCarId) await tx.$queryRaw`SELECT 1 FROM "LoanCar" WHERE "id" = ${loanCarId} FOR UPDATE`;
    const appointment = await tx.appointment.findUnique({ where: { id } });
    if (!appointment) return "Ce rendez-vous n'existe plus.";
    if (loanCarId) {
      const car = await tx.loanCar.findFirst({ where: { id: loanCarId, site: appointment.site } });
      if (!car) return "Cette voiture n'est plus dans la liste.";
      const taken = await loanTakenBy(tx, loanCarId, id, appointment.scheduledAt);
      if (taken) return `${car.name} est déjà prévue pour ${taken}.`;
    }
    await tx.appointment.update({ where: { id }, data: { loanCarId } });
    return null;
  });
  refresh();
  if (result) return { ok: false, message: result };
  return { ok: true, message: loanCarId ? "Voiture prêtée" : "Voiture de prêt reprise" };
}
