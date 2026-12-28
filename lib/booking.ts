import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { Site } from "@/lib/generated/prisma/enums";
import { fromParisInput, toParisInput } from "@/lib/paris-time";
import { getSettings } from "@/lib/settings";
import { SERVICE_MINUTES } from "@/lib/sites";
import { freeTimes, HORIZON_DAYS, openDays } from "@/lib/slots";

const DAY_MS = 86_400_000;
/** Aucune voiture ne reste plus longtemps au planning (voir `durationMin`). */
const LONGEST_MS = 600 * 60_000;

export class SlotTakenError extends Error {}

/** Durée prévue d'une prestation, ou rien si elle demande d'abord un devis. */
export const minutesFor = (site: Site, service: string): number | undefined =>
  Object.hasOwn(SERVICE_MINUTES[site], service) ? SERVICE_MINUTES[site][service] : undefined;

/** Une demande en attente tient sa place autant qu'un rendez-vous confirmé. */
const readBusy = async (tx: Prisma.TransactionClient, site: Site, from: Date, to: Date, except?: string) => {
  const rows = await tx.appointment.findMany({
    where: {
      site,
      id: except ? { not: except } : undefined,
      status: { in: ["NOUVEAU", "CONFIRME"] },
      scheduledAt: { gte: new Date(from.getTime() - LONGEST_MS), lt: to },
    },
    select: { scheduledAt: true, durationMin: true },
  });
  return rows.map(({ scheduledAt, durationMin }) => ({ start: scheduledAt!, durationMin }));
};

export async function readOpenDays(site: Site, durationMin: number, except?: string) {
  const now = new Date();
  const [settings, busy] = await Promise.all([
    getSettings(site),
    readBusy(db, site, now, new Date(now.getTime() + (HORIZON_DAYS + 1) * DAY_MS), except),
  ]);
  return openDays(durationMin, settings, busy, now);
}

/**
 * Prend un créneau. Le verrou est par garage : deux clients sur la dernière place
 * passent l'un après l'autre, et le second la voit prise.
 */
export async function holdSlot(
  site: Site,
  at: string,
  durationMin: number,
  save: (tx: Prisma.TransactionClient, scheduledAt: Date) => Promise<void>,
  except?: string,
) {
  const settings = await getSettings(site);
  const scheduledAt = fromParisInput(at);
  // Un « 31 avril » deviendrait le 1er mai sans passer par ses jours fermés.
  if (!scheduledAt || toParisInput(scheduledAt) !== at) throw new SlotTakenError();
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`creneaux:${site}`}))`;
    const busy = await readBusy(tx, site, scheduledAt, new Date(scheduledAt.getTime() + LONGEST_MS), except);
    const day = at.slice(0, 10);
    const inHorizon = scheduledAt.getTime() < Date.now() + HORIZON_DAYS * DAY_MS;
    if (!inHorizon || !freeTimes(day, durationMin, settings, busy, new Date()).includes(at.slice(11))) throw new SlotTakenError();
    await save(tx, scheduledAt);
  });
}
