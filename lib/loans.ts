import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";

const HALF_DAY_MS = 43_200_000;

/** Le client qui a déjà cette voiture de prêt au même moment, s'il y en a un. Une demande en attente compte. */
export async function loanTakenBy(tx: Prisma.TransactionClient, loanCarId: string, id: string, scheduledAt: Date | null) {
  const around = (scheduledAt ?? new Date()).getTime();
  // Une voiture dehors aujourd'hui peut très bien servir la semaine prochaine.
  const today = around - Date.now() < HALF_DAY_MS;
  const taken = await tx.appointment.findFirst({
    where: {
      id: { not: id }, loanCarId, pickedUpAt: null,
      OR: [
        // Encore dehors : son client n'est pas revenu chercher la sienne.
        ...(today ? [{ status: "TERMINE" as const }, { status: "CONFIRME" as const, startedAt: { not: null } }] : []),
        { status: { in: ["NOUVEAU", "CONFIRME"] }, scheduledAt: { gte: new Date(around - HALF_DAY_MS), lt: new Date(around + HALF_DAY_MS) } },
      ],
    },
    select: { contactName: true },
  });
  return taken && (taken.contactName || "un autre client");
}

/** Après un changement de date : la voiture de prêt déjà promise ce jour-là se retire, et on le dit. */
export async function dropTakenLoan(id: string) {
  return db.$transaction(async (tx) => {
    const a = await tx.appointment.findUnique({ where: { id }, include: { loanCar: true } });
    if (!a?.loanCar || !["NOUVEAU", "CONFIRME"].includes(a.status)) return "";
    await tx.$queryRaw`SELECT 1 FROM "LoanCar" WHERE "id" = ${a.loanCar.id} FOR UPDATE`;
    const holder = await loanTakenBy(tx, a.loanCar.id, id, a.scheduledAt);
    if (!holder) return "";
    await tx.appointment.update({ where: { id }, data: { loanCarId: null } });
    return ` ${a.loanCar.name} est déjà prévue ce jour-là pour ${holder} : choisissez une autre voiture de prêt.`;
  });
}
