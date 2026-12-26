/**
 * Crée le compte du back-office, ou change son mot de passe s'il existe.
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... pnpm admin:create
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../lib/generated/prisma/client";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (!email?.includes("@") || !password || password.length < 12) {
  console.error("Renseignez ADMIN_EMAIL et ADMIN_PASSWORD (12 caractères au minimum).");
  process.exit(1);
}

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL }),
});

const user = await db.user.upsert({
  where: { email },
  update: {},
  create: { id: randomUUID(), email, name: process.env.ADMIN_NAME ?? "Atelier", emailVerified: true },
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
console.log(`Compte prêt : ${email}`);
