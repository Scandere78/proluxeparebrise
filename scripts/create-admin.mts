/**
 * Crée le compte du back-office, ou change son pseudo et son mot de passe s'il existe.
 * Le garage n'a qu'un compte : l'ancien accès se ferme à chaque passage.
 *   ADMIN_PASSWORD=... pnpm admin:create (pseudo d'ADMIN_PSEUDO, sinon celui en place, sinon « admin »)
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../lib/generated/prisma/client";

const wanted = process.env.ADMIN_PSEUDO?.trim().toLowerCase() || undefined;
const password = process.env.ADMIN_PASSWORD;
if (!/^[a-z0-9_.]{3,30}$/.test(wanted ?? "admin") || !password || password.length < 12) {
  console.error("Renseignez ADMIN_PASSWORD (12 caractères au minimum). ADMIN_PSEUDO : 3 à 30 lettres sans accent ou chiffres.");
  process.exit(1);
}

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL }),
});

const users = await db.user.findMany();
if (users.length > 1) {
  console.error(`${users.length} comptes existent, un seul est attendu. Rien n'a changé.`);
  process.exit(1);
}
const username = wanted ?? users[0]?.username ?? "admin";
const user = users[0]
  ? await db.user.update({ where: { id: users[0].id }, data: { username } })
  : await db.user.create({
      // La base demande une adresse : celle-ci ne peut recevoir aucun mail.
      data: { id: randomUUID(), username, email: "atelier@admin.invalid", name: process.env.ADMIN_NAME ?? "Atelier", emailVerified: true },
    });
await db.$transaction([
  db.session.deleteMany({ where: { userId: user.id } }),
  db.account.deleteMany({ where: { userId: user.id, providerId: "credential" } }),
  db.account.create({
    data: {
      id: randomUUID(),
      userId: user.id,
      accountId: user.id,
      providerId: "credential",
      password: await hashPassword(password),
    },
  }),
]);
await db.$disconnect();
console.log(`Compte prêt : ${username}`);
