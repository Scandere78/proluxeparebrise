import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { db } from "@/lib/db";

/** Un abonné IPv6 dispose de tout un /64 : on compte le réseau, pas l'adresse. */
export function networkOf(ip: string) {
  if (!ip.includes(":") || ip.startsWith("::ffff:")) return ip.replace("::ffff:", "");
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full =
    tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return full.slice(0, 4).join(":");
}

/** Ni adresse IP ni e-mail en clair dans la base (RGPD). */
const hidden = (value: string) => createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "").update(value).digest("base64url").slice(0, 22);

async function visitorKey() {
  const list = await headers();
  const ip = list.get("x-real-ip") ?? list.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  return hidden(networkOf(ip));
}

/**
 * Compteur en une seule requête SQL : deux envois simultanés ne peuvent pas
 * passer tous les deux sous la limite, même traités par deux instances.
 */
export async function consume(key: string, max: number, windowSeconds: number) {
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RequestLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, now() + ${windowSeconds}::int * interval '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RequestLimit"."resetAt" < now() THEN 1 ELSE "RequestLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RequestLimit"."resetAt" < now()
        THEN now() + ${windowSeconds}::int * interval '1 second'
        ELSE "RequestLimit"."resetAt" END
    RETURNING "count"`;
  // Ménage occasionnel des compteurs expirés, sans tâche planifiée à maintenir.
  if (Math.random() < 0.02) {
    await db.requestLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
  }
  return rows[0].count <= max;
}

export async function allowVisitor(action: string, max: number, windowSeconds: number) {
  return consume(`${action}:${await visitorKey()}`, max, windowSeconds);
}

/** Limite par destinataire : changer d'adresse IP ne permet pas d'inonder la boîte de quelqu'un. */
export const allowEmail = (action: string, email: string, max: number, windowSeconds: number) =>
  consume(`${action}:${hidden(email.trim().toLowerCase())}`, max, windowSeconds);
