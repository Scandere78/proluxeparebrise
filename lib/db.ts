import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  // Peu de connexions par instance : en serverless, ce sont les instances qui se multiplient.
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL ?? "",
    max: 5,
    // Une base Neon endormie ou un pic de visites : mieux vaut attendre un peu que montrer une erreur.
    connectionTimeoutMillis: 15_000,
  });
  return new PrismaClient({ adapter, transactionOptions: { maxWait: 15_000 } });
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
