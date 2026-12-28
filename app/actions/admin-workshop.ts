"use server";

import type { AdminResult } from "@/app/actions/admin";
import { refresh } from "@/lib/admin/refresh";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";

const EXTRA_MIN = 30;
const LONGEST_MIN = 600;

type Move = { from: Prisma.AppointmentWhereInput; to: () => Prisma.AppointmentUpdateManyMutationInput; done: string };

/** Chaque geste de l'atelier, et l'état dont il part : un écran périmé ne fait jamais reculer une voiture. */
const MOVES = {
  start: { from: { status: "CONFIRME", startedAt: null }, to: () => ({ startedAt: new Date() }), done: "Travail commencé" },
  unstart: { from: { status: "CONFIRME", startedAt: { not: null } }, to: () => ({ startedAt: null }), done: "Remise en attente" },
  finish: { from: { status: "CONFIRME" }, to: () => ({ status: "TERMINE" }), done: "Travail terminé, il reste à facturer" },
  unfinish: {
    from: { status: "TERMINE", pickedUpAt: null, invoices: { none: { kind: "FACTURE", creditedById: null } } },
    to: () => ({ status: "CONFIRME" }),
    done: "Travail repris",
  },
  giveBack: { from: { status: "TERMINE", pickedUpAt: null }, to: () => ({ pickedUpAt: new Date() }), done: "Voiture rendue" },
  ungiveBack: { from: { status: "TERMINE", pickedUpAt: { not: null } }, to: () => ({ pickedUpAt: null }), done: "Voiture de retour dans la liste" },
  longer: {
    from: { status: "CONFIRME", durationMin: { lte: LONGEST_MIN - EXTRA_MIN } },
    to: () => ({ durationMin: { increment: EXTRA_MIN } }),
    done: "30 minutes ajoutées",
  },
  shorter: {
    from: { status: "CONFIRME", durationMin: { gt: EXTRA_MIN } },
    to: () => ({ durationMin: { decrement: EXTRA_MIN } }),
    done: "30 minutes retirées",
  },
} satisfies Record<string, Move>;

export type CarMove = keyof typeof MOVES;

/** Un bouton de l'atelier : commencer, terminer, rendre les clés, ou revenir en arrière. */
export async function moveCar(id: string, name: CarMove): Promise<AdminResult> {
  await requireAdmin();
  const move: Move | undefined = Object.hasOwn(MOVES, name) ? MOVES[name] : undefined;
  if (!move || typeof id !== "string") return { ok: false, message: "Action inconnue." };
  const { count } = await db.$transaction(async (tx) => {
    // Verrou de ligne : une facture en train de naître est vue avant de reprendre un travail.
    await tx.$queryRaw`SELECT 1 FROM "Appointment" WHERE "id" = ${id} FOR UPDATE`;
    return tx.appointment.updateMany({ where: { id, ...move.from }, data: move.to() });
  });
  refresh();
  return count ? { ok: true, message: move.done } : { ok: false, message: "Cette voiture a changé entre-temps, rien n'est modifié." };
}
