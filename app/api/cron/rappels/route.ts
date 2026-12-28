import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { purgeOldCustomers, purgeOldPhotos } from "@/lib/admin/purge";
import { CATALOG_TAG } from "@/lib/catalog";
import { db } from "@/lib/db";
import { tellAppointment } from "@/lib/notify";
import { parisBounds } from "@/lib/paris-time";
import { confirmLate, recheckRefunds, settleStalePayments } from "@/lib/payments";

export const maxDuration = 60;

function isAllowed(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return Boolean(secret) && given.length === wanted.length && timingSafeEqual(given, wanted);
}

/** Une fois par jour (vercel.json) : rappelle les rendez-vous du lendemain, puis fait le ménage. */
export async function GET(request: Request) {
  if (!isAllowed(request)) return new Response("Accès refusé", { status: 401 });
  // Les rappels d'abord : demain, il serait trop tard. Une étape en panne ne retient pas les suivantes.
  let sent = 0;
  const steps = { rappels: async () => (sent = await remind()), paiements: settleStalePayments, confirmations: confirmLate, fiches: purgeOldCustomers, photos: purgeOldPhotos, remboursements: recheckRefunds };
  const failed: string[] = [];
  for (const [name, step] of Object.entries(steps)) {
    try {
      await step();
    } catch (error) {
      failed.push(name);
      console.error("Tâche du soir", name, error);
    }
  }
  revalidateTag(CATALOG_TAG);
  return Response.json({ rappels: sent, pannes: failed }, { status: failed.length ? 500 : 200 });
}

async function remind() {
  const { dayEnd } = parisBounds();
  const tomorrow = parisBounds(new Date(dayEnd.getTime() + 12 * 60 * 60_000));
  const cars = await db.appointment.findMany({
    where: { status: "CONFIRME", startedAt: null, scheduledAt: { gte: tomorrow.dayStart, lt: tomorrow.dayEnd } },
    select: { id: true, scheduledAt: true, remindedFor: true },
  });
  let sent = 0;
  for (const { id, scheduledAt, remindedFor } of cars) {
    if (remindedFor?.getTime() === scheduledAt!.getTime()) continue;
    // Réservé avant d'envoyer : une tâche lancée deux fois ne fait pas deux mails.
    const { count } = await db.appointment.updateMany({ where: { id, scheduledAt, remindedFor }, data: { remindedFor: scheduledAt } });
    if (!count) continue;
    if ((await tellAppointment(id, "reminder")).ok) sent++;
    else await db.appointment.updateMany({ where: { id, scheduledAt }, data: { remindedFor } });
  }
  return sent;
}
