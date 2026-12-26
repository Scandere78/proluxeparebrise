import "dotenv/config";
import { execSync } from "node:child_process";
import { Client } from "pg";

/** Une base à part, toujours locale : les tests ne touchent jamais aux données de travail. */
export function testDatabaseUrl() {
  const url = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/none");
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("Les tests ne tournent que sur une base locale.");
  url.pathname = "/prolux_test";
  return url.href;
}

export default async function setup() {
  const url = testDatabaseUrl();
  const admin = new Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = 'prolux_test'");
  if (!rowCount) await admin.query('CREATE DATABASE "prolux_test"');
  await admin.end();
  execSync("pnpm exec prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
    stdio: "pipe",
  });
}
