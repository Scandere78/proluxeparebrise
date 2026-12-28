import "dotenv/config";
import { execSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { Client } from "pg";

/** Une base à part, toujours locale : les tests ne touchent jamais aux données de travail. */
export function testDatabaseUrl() {
  const url = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/none");
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("Les tests ne tournent que sur une base locale.");
  url.pathname = "/prolux_test";
  return url.href;
}

/** Lancer Prisma prend une minute sur une petite machine : inutile quand toutes les migrations sont déjà là. */
async function isUpToDate(url: string) {
  const test = new Client({ connectionString: url });
  await test.connect();
  try {
    const { rows } = await test.query<{ migration_name: string }>("SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL");
    const applied = new Set(rows.map((row) => row.migration_name));
    const wanted = readdirSync("prisma/migrations", { withFileTypes: true }).filter((entry) => entry.isDirectory());
    return wanted.every(({ name }) => applied.has(name));
  } catch {
    return false; // Base neuve : la table des migrations n'existe pas encore.
  } finally {
    await test.end();
  }
}

export default async function setup() {
  const url = testDatabaseUrl();
  const admin = new Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = 'prolux_test'");
  if (!rowCount) await admin.query('CREATE DATABASE "prolux_test"');
  await admin.end();
  if (await isUpToDate(url)) return;
  execSync("pnpm exec prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
    stdio: "pipe",
  });
}
