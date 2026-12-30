import "server-only";
import { cache } from "react";
import { weekOf } from "@/lib/admin/calendar";
import { db } from "@/lib/db";
import type { Site } from "@/lib/generated/prisma/enums";
import { toParisInput } from "@/lib/paris-time";

/** Les voitures de la semaine en cours. Lues une fois, le téléphone et l'ordinateur les montrent chacun à leur façon. */
export const readWeek = cache(async (garage: Site | null) => {
  const week = weekOf(undefined);
  const cars = await db.appointment.findMany({
    where: { site: garage ?? undefined, status: { in: ["CONFIRME", "TERMINE"] }, scheduledAt: { gte: week.start, lt: week.end } },
    orderBy: { scheduledAt: "asc" },
    select: { id: true, site: true, status: true, scheduledAt: true, startedAt: true, vehicle: true, plate: true, service: true, customer: { select: { name: true } } },
  });
  return { ...week, carsOn: (day: string) => cars.filter((car) => toParisInput(car.scheduledAt!).startsWith(day)) };
});
