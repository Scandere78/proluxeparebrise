import "server-only";
import nodemailer, { type SendMailOptions } from "nodemailer";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

/** Chaque garage écrit depuis sa propre boîte : le client répond à la bonne adresse. */
function mailbox(site: Site) {
  const user = process.env[`${site}_SMTP_USER`];
  const pass = process.env[`${site}_SMTP_PASSWORD`];
  return user && pass ? { user, pass } : null;
}

export const isMailReady = (site: Site) => mailbox(site) !== null;

export async function sendMail(site: Site, message: Pick<SendMailOptions, "to" | "subject" | "text" | "html" | "attachments">) {
  const auth = mailbox(site);
  if (!auth) throw new Error(`Boîte mail non reliée : ${site}`);
  const port = Number(process.env.SMTP_PORT ?? 465);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port,
    secure: port === 465,
    requireTLS: port !== 465 && process.env.NODE_ENV === "production",
    auth,
    // Sans ces limites, un serveur muet bloquerait la page dix minutes.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  try {
    await transport.sendMail({ ...message, from: { name: SITES[site].name, address: auth.user } });
  } finally {
    transport.close();
  }
}
