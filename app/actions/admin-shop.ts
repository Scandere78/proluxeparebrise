"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import type { AdminResult } from "@/app/actions/admin";
import { GARAGE_COOKIE } from "@/lib/admin/garage";
import { refresh } from "@/lib/admin/refresh";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { OrderError, setOrderStatus } from "@/lib/orders";
import { fromParisInput } from "@/lib/paris-time";
import { siteSchema } from "@/lib/validation";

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
const moveSchema = z.object({ id: z.string().min(1).max(40), seen: spot, next: spot });

/** Voiture glissée dans l'agenda. `seen` est ce que montrait l'écran : si quelqu'un l'a bougée, rien n'est écrasé. */
export async function moveAppointment(input: z.input<typeof moveSchema>): Promise<AdminResult> {
  await requireAdmin();
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Horaire illisible, rien n'a bougé." };
  const { id, seen, next } = parsed.data;
  const { count } = await db.appointment.updateMany({ where: { id, ...seen }, data: next });
  refresh();
  return count
    ? { ok: true, message: "Agenda à jour" }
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
  return { ok: true, message: ready ? "Commande prête" : "Commande remise à préparer" };
}
