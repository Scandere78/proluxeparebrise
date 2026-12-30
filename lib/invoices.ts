import "server-only";
import { db } from "@/lib/db";
import type { Invoice, Prisma } from "@/lib/generated/prisma/client";
import { invoiceLinesSchema, invoiceTotals } from "@/lib/invoice-math";
import { issuerSchema, type InvoiceInput, type IssuerData } from "@/lib/invoice-schemas";
import { renderInvoice } from "@/lib/invoice-pdf";
import { isMailReady, sendMail } from "@/lib/mail";
import { toParisInput } from "@/lib/paris-time";
import { SITES } from "@/lib/sites";

export class InvoiceError extends Error {}

export const customerCode = (number: number) => `CL${String(number).padStart(5, "0")}`;

const PREFIX = { PROLUXE: "P", CENTRALE: "C", PIECES: "LP" } as const;

type Draft = Omit<Prisma.InvoiceUncheckedCreateInput, "number" | "issuedAt" | "seller" | "lines"> & {
  lines: InvoiceInput["lines"];
  seller: IssuerData;
};

/**
 * Numéro et facture naissent dans la même transaction : le compteur est verrouillé
 * jusqu'au bout, donc ni trou ni doublon, même avec deux factures au même instant.
 */
async function issue(tx: Prisma.TransactionClient, draft: Draft) {
  const issuedAt = new Date();
  const year = Number(toParisInput(issuedAt).slice(0, 4));
  const { last } = await tx.invoiceCounter.upsert({
    where: { site_year: { site: draft.site, year } },
    update: { last: { increment: 1 } },
    create: { site: draft.site, year, last: 1 },
  });
  const number = `${PREFIX[draft.site]}-${year}-${String(last).padStart(4, "0")}`;
  return tx.invoice.create({ data: { ...draft, number, issuedAt } });
}

const RESEND_AFTER_MS = 60_000;
const ALREADY = "Cette vente a déjà sa facture.";

const COPIED = ["site", "buyerName", "buyerAddress", "buyerEmail", "buyerSiren", "vehicle", "plate", "vin",
  "firstRegistration", "paymentMethod", "depositCents"] as const;

/** Le même envoi reçu deux fois, après une coupure réseau, rend la facture déjà créée. */
function sameInvoice(invoice: Invoice, input: Omit<InvoiceInput, "id">) {
  const lines = (value: unknown) => JSON.stringify(invoiceLinesSchema.parse(value));
  return (
    COPIED.every((name) => invoice[name] === input[name]) &&
    invoice.serviceDate.toISOString().slice(0, 10) === input.serviceDate &&
    lines(invoice.lines) === lines(input.lines)
  );
}

export async function createInvoice(input: Omit<InvoiceInput, "id"> & { id?: string }) {
  const row = await db.issuer.findUnique({ where: { site: input.site } });
  if (!row) throw new InvoiceError(`Faites la première facture de ${SITES[input.site].name} depuis Nouvelle facture, pour confirmer son identité.`);
  const { data: seller } = issuerSchema.safeParse(row);
  if (!seller) throw new InvoiceError(`L'identité de ${SITES[input.site].name} est incomplète. Complétez-la dans les réglages.`);
  const totals = invoiceTotals(input.lines, seller.vatExempt);
  if (totals.totalCents <= 0) throw new InvoiceError("Le total doit être supérieur à zéro.");
  if (input.depositCents > totals.totalCents) throw new InvoiceError("L'acompte dépasse le total.");

  const { orderId, appointmentId, customerId, serviceDate, ...rest } = input;
  // Un virement arrive plus tard ; les autres moyens se règlent au comptoir.
  let paid = rest.paymentMethod && rest.paymentMethod !== "Virement" ? { paidAt: new Date(), paidBy: rest.paymentMethod as string } : null;
  let { depositCents } = rest;
  return db.$transaction(async (tx) => {
    if (orderId) {
      // Même verrou que l'annulation : une commande ne peut pas être annulée pendant qu'on la facture.
      await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({ where: { id: orderId }, select: { status: true, totalCents: true, paidAt: true, refundedAt: true, refundedCents: true, withdrawalDue: true } });
      if (order?.status === "ANNULEE") throw new InvoiceError("Cette commande est annulée.");
      if (order?.status === "PAIEMENT") throw new InvoiceError("Le client est en train de payer cette commande.");
      if (order?.refundedAt || order?.withdrawalDue) throw new InvoiceError("Cette commande est à rembourser, elle ne se facture plus.");
      if (order?.paidAt) {
        // Payé en ligne : c'est un acompte. Un montage ajouté sur la facture reste à encaisser.
        depositCents = Math.min(order.totalCents - order.refundedCents, totals.totalCents);
        if (depositCents === totals.totalCents) paid = { paidAt: order.paidAt, paidBy: "Carte bancaire, en ligne" };
      }
    }
    if (appointmentId) {
      // Pareil pour une voiture : ni annulée ni rouverte pendant qu'on la facture.
      await tx.$queryRaw`SELECT 1 FROM "Appointment" WHERE "id" = ${appointmentId} FOR UPDATE`;
      const { count } = await tx.appointment.updateMany({
        where: { id: appointmentId, status: { in: ["CONFIRME", "TERMINE"] } },
        data: { status: "TERMINE" },
      });
      if (count === 0) throw new InvoiceError("Ce rendez-vous a changé entre-temps, rien n'est facturé.");
    }
    // Le verrou passe avant le contrôle : un double clic voit la première facture.
    await tx.$queryRaw`SELECT 1 FROM "Issuer" WHERE "site"::text = ${input.site} FOR UPDATE`;
    const sent = input.id ? await tx.invoice.findUnique({ where: { id: input.id } }) : null;
    if (sent) {
      if (sameInvoice(sent, { ...input, depositCents })) return sent;
      throw new InvoiceError(`La facture ${sent.number} est déjà créée. Retrouvez-la dans la liste des factures.`);
    }
    const source = orderId ? { orderId } : appointmentId ? { appointmentId } : null;
    if (source && (await tx.invoice.count({ where: { ...source, kind: "FACTURE", creditedById: null } }))) {
      throw new InvoiceError(ALREADY);
    }
    const customer = customerId
      ? await tx.customer.findUnique({ where: { id: customerId }, select: { number: true } })
      : null;
    return issue(tx, {
      ...rest,
      depositCents,
      buyerCode: customer ? customerCode(customer.number) : "",
      ...totals,
      ...paid,
      seller,
      serviceDate: new Date(serviceDate),
      orderId: orderId || null,
      appointmentId: appointmentId || null,
      customerId: customerId || null,
    });
  });
}

/** Une vente payée au comptoir : tout est déjà connu, la facture part sans ressaisie. */
export async function createInvoiceFromOrder(orderId: string) {
  const order = await db.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { items: { include: { product: { select: { reference: true } } } }, customer: true },
  });
  if (order.refundedCents) throw new InvoiceError("Une partie est déjà remboursée. Faites la facture à la main, avec ce que le client garde.");
  return createInvoice({
    site: "CENTRALE",
    orderId,
    appointmentId: "",
    customerId: order.customerId,
    buyerName: order.customer.company || order.customer.name,
    buyerAddress: order.customer.address,
    // L'adresse donnée pour cette commande passe avant celle de la fiche, peut-être ancienne.
    buyerEmail: order.contactEmail || order.customer.email,
    buyerSiren: order.customer.siren,
    vehicle: "",
    plate: "",
    vin: "",
    firstRegistration: "",
    paymentMethod: order.paidAt ? "Carte bancaire" : "",
    depositCents: 0,
    serviceDate: toParisInput(new Date()).slice(0, 10),
    lines: order.items.map((item) => ({
      code: item.product?.reference || undefined,
      label: item.name,
      quantity: item.quantity,
      unitCents: item.unitCents,
    })),
  });
}

/** Annule une facture émise par un avoir du même montant, seule correction permise. */
export async function creditInvoice(id: string) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`;
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id } });
    if (invoice.kind === "AVOIR" || invoice.creditedById) throw new InvoiceError("Cette facture est déjà annulée.");
    const credit = await issue(tx, {
      site: invoice.site,
      kind: "AVOIR",
      seller: issuerSchema.parse(invoice.seller),
      serviceDate: invoice.serviceDate,
      buyerName: invoice.buyerName,
      buyerAddress: invoice.buyerAddress,
      buyerEmail: invoice.buyerEmail,
      buyerSiren: invoice.buyerSiren,
      vehicle: invoice.vehicle,
      plate: invoice.plate,
      vin: invoice.vin,
      firstRegistration: invoice.firstRegistration,
      buyerCode: invoice.buyerCode,
      lines: [
        { label: `Annulation de la facture ${invoice.number}`, quantity: 1, unitCents: -invoice.totalCents },
      ],
      netCents: -invoice.netCents,
      vatCents: -invoice.vatCents,
      totalCents: -invoice.totalCents,
      customerId: invoice.customerId,
      orderId: invoice.orderId,
      appointmentId: invoice.appointmentId,
    });
    await tx.invoice.update({ where: { id }, data: { creditedById: credit.id } });
    return credit;
  });
}

/** Le PDF est fabriqué une fois puis gardé : la copie du client et la nôtre restent identiques. */
export async function invoicePdf(invoice: Invoice): Promise<Uint8Array<ArrayBuffer>> {
  if (invoice.pdf) return new Uint8Array(invoice.pdf);
  const pdf = new Uint8Array(
    await renderInvoice({
      ...invoice,
      lines: invoiceLinesSchema.parse(invoice.lines),
      seller: issuerSchema.parse(invoice.seller),
    }),
  );
  const { count } = await db.invoice.updateMany({ where: { id: invoice.id, pdf: null }, data: { pdf } });
  if (count) return pdf;
  const saved = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id }, select: { pdf: true } });
  return new Uint8Array(saved.pdf!);
}

export async function sendInvoice(id: string): Promise<{ ok: boolean; message: string }> {
  const invoice = await db.invoice.findUniqueOrThrow({ where: { id } });
  if (!invoice.buyerEmail) return { ok: false, message: "Ce client n'a pas d'adresse e-mail." };
  if (!isMailReady(invoice.site)) {
    return { ok: false, message: `La boîte mail de ${SITES[invoice.site].name} n'est pas encore reliée.` };
  }
  // L'envoi se réserve avant de partir : deux clics au même instant ne font pas deux mails.
  const { count } = await db.invoice.updateMany({
    where: { id, OR: [{ sentAt: null }, { sentAt: { lt: new Date(Date.now() - RESEND_AFTER_MS) } }] },
    data: { sentAt: new Date() },
  });
  if (count === 0) return { ok: false, message: "Un envoi vient déjà de partir. Attendez une minute avant de recommencer." };
  const word = invoice.kind === "AVOIR" ? "avoir" : "facture";
  const garage = SITES[invoice.site].name;
  try {
    await sendMail(invoice.site, {
      to: invoice.buyerEmail,
      subject: `Votre ${word} ${invoice.number}, ${garage}`,
      text: `Bonjour ${invoice.buyerName},\n\nVous trouverez votre ${word} ${invoice.number} en pièce jointe.\n\nMerci de votre confiance,\n${garage}`,
      attachments: [
        {
          filename: `${word}-${invoice.number}.pdf`,
          content: Buffer.from(await invoicePdf(invoice)),
          contentType: "application/pdf",
        },
      ],
    });
  } catch (error) {
    await db.invoice.update({ where: { id }, data: { sentAt: invoice.sentAt } });
    console.error(`Envoi de ${invoice.number} impossible`, error instanceof Error ? error.message : error);
    return { ok: false, message: "Le mail n'est pas parti. Vérifiez l'adresse, puis réessayez." };
  }
  return { ok: true, message: `Envoyée à ${invoice.buyerEmail}` };
}
