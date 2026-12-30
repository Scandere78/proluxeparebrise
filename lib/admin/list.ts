import "server-only";
import { z } from "zod";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { Site } from "@/lib/generated/prisma/enums";
import { literal } from "@/lib/like";
import { normalizePhone } from "@/lib/validation";

export const ADMIN_PAGE_SIZE = 30;

const schema = z.object({
  q: z.string().trim().max(60).catch("").default(""),
  statut: z.string().max(20).catch("").default(""),
  tri: z.string().max(12).catch("").default(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  /// Une commande précise, sans confondre son numéro avec un bout de téléphone.
  numero: z.coerce.number().int().min(1).max(2_147_483_647).optional().catch(undefined),
});

export type ListParams = z.infer<typeof schema>;
export const readListParams = (raw: Record<string, string | string[] | undefined>) => schema.parse(raw);

export const paging = (page: number) => ({ skip: (page - 1) * ADMIN_PAGE_SIZE, take: ADMIN_PAGE_SIZE });

/** Recherche un client par nom, e-mail ou téléphone, quelle que soit la façon de l'écrire. */
export function customerSearch(q: string) {
  if (!q) return undefined;
  // Les chiffres d'une plaque se retrouvent dans des téléphones d'inconnus : on n'y cherche qu'un numéro.
  const digits = /^[\d\s.+()-]+$/.test(q) ? q.replace(/\D/g, "").replace(/^0/, "") : "";
  return {
    OR: [
      { name: { contains: literal(q), mode: "insensitive" as const } },
      { company: { contains: literal(q), mode: "insensitive" as const } },
      { email: { contains: literal(q), mode: "insensitive" as const } },
      ...(digits.length >= 3 ? [{ phone: { contains: normalizePhone(q) ?? digits } }] : []),
    ],
  };
}

/** Une plaque se cherche avec ou sans tirets : « ab123cd » retrouve « AB-123-CD ». */
export function plateSearch(q: string) {
  const bare = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const dashed = bare.replace(/^([A-Z]{2})(\d{1,3})([A-Z]{0,2})$/, (_, a, b, c) => [a, b, c].filter(Boolean).join("-"));
  return [...new Set([q.toUpperCase(), bare, dashed])]
    .filter((form) => form.length >= 2)
    .map((form) => ({ plate: { contains: literal(form) } }));
}

/** Les factures que le client n'a pas encore reçues, ni par mail ni en main propre. */
export const INVOICE_TO_GIVE = {
  kind: "FACTURE",
  sentAt: null,
  handedAt: null,
  creditedById: null,
} satisfies Prisma.InvoiceWhereInput;

/** L'argent attendu, du client ou de son assurance. */
export const INVOICE_TO_COLLECT = { kind: "FACTURE", paidAt: null, creditedById: null } satisfies Prisma.InvoiceWhereInput;

/** Payées en ligne, puis annulées, rétractées ou mal remboursées : l'argent est encore chez nous. */
export const ORDER_TO_REFUND = {
  paidAt: { not: null },
  refundedAt: null,
  OR: [{ status: "ANNULEE" }, { withdrawalDue: true }, { refundFailedAt: { not: null } }],
} satisfies Prisma.OrderWhereInput;

/** Les clients d'un garage. Une fiche sans aucune visite reste visible partout, elle vient d'être créée. */
export const customersOf = (site: Site): Prisma.CustomerWhereInput => ({
  OR: [
    { appointments: { some: { site } } },
    { invoices: { some: { site } } },
    ...(site === "CENTRALE" ? [{ orders: { some: {} } }] : []),
    { appointments: { none: {} }, orders: { none: {} }, invoices: { none: {} } },
  ],
});
