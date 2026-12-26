import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";

export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),
  // Aucun compte ne se crée depuis le site : voir scripts/create-admin.mts.
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
  rateLimit: {
    enabled: true,
    storage: "database",
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/change-password": { window: 60, max: 5 },
    },
  },
});

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

/** À appeler en tête de chaque page, action et route du back-office. */
export async function requireAdmin() {
  const session = await getSession();
  if (!session) redirect("/connexion");
  return session.user;
}
