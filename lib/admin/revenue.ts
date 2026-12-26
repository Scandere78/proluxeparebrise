import "server-only";
import { db } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";
import type { Site } from "@/lib/generated/prisma/enums";
import { fromParisInput, toParisInput } from "@/lib/paris-time";

const pad = (value: number) => String(value).padStart(2, "0");
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Cumul facturé jour par jour, avoirs déduits : le mois en cours jusqu'à aujourd'hui, et le mois d'avant en entier. */
export async function monthlyRevenue(site: Site | undefined, now = new Date()) {
  const [year, month, today] = toParisInput(now).slice(0, 10).split("-").map(Number);
  const [lastYear, lastMonth] = month === 1 ? [year - 1, 12] : [year, month - 1];
  const start = fromParisInput(`${lastYear}-${pad(lastMonth)}-01T00:00`)!;

  const rows = await db.$queryRaw<{ day: string; cents: number }[]>`
    SELECT to_char("issuedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS day,
           SUM("totalCents")::float8 AS cents
    FROM "Invoice"
    WHERE "issuedAt" >= ${start} ${site ? Prisma.sql`AND "site"::text = ${site}` : Prisma.empty}
    GROUP BY 1`;
  const byDay = new Map(rows.map(({ day, cents }) => [day, cents]));

  const cumulate = (y: number, m: number, days: number) => {
    let total = 0;
    return Array.from({ length: days }, (_, index) => (total += byDay.get(`${y}-${pad(m)}-${pad(index + 1)}`) ?? 0));
  };
  return {
    current: cumulate(year, month, today),
    previous: cumulate(lastYear, lastMonth, daysIn(lastYear, lastMonth)),
    days: Math.max(daysIn(year, month), daysIn(lastYear, lastMonth)),
    month: `${year}-${pad(month)}`,
    lastMonth: `${lastYear}-${pad(lastMonth)}`,
  };
}
