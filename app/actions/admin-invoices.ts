"use server";

import { revalidatePath } from "next/cache";
import type { AdminResult } from "@/app/actions/admin";
import { refresh } from "@/lib/admin/refresh";
import { goTo } from "@/lib/admin/go-to";
import { requireAdmin } from "@/lib/auth";
import { askJson, explainAiError, isAiReady } from "@/lib/ai";
import { sameBuyer } from "@/lib/buyer-name";
import { db } from "@/lib/db";
import type { Site } from "@/lib/generated/prisma/enums";
import { checkDraft, draftInstructions, spokenSchema, type InvoiceDraft } from "@/lib/invoice-draft";
import { parseQuantity, parseSignedEuros } from "@/lib/invoice-math";
import { invoiceSchema, issuerSchema, PAYMENT_METHODS, type InvoiceInput } from "@/lib/invoice-schemas";
import { createInvoice, creditInvoice, InvoiceError, sendInvoice } from "@/lib/invoices";
import { KNOWN_ISSUERS } from "@/lib/known-issuer";
import { toParisInput } from "@/lib/paris-time";
import { consume } from "@/lib/rate-limit";
import { TERMS_PATH } from "@/lib/sites";
import { fieldErrors, parseEuros, siteSchema } from "@/lib/validation";
import { z } from "zod";

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

/** Lit les lignes tapées. Une phrase au lieu des lignes : ce qu'il manque. */
function readLines(form: FormData): InvoiceInput["lines"] | string {
  const codes = form.getAll("code").map(String);
  const labels = form.getAll("label").map(String);
  const quantities = form.getAll("quantity").map(String);
  const prices = form.getAll("price").map(String);
  const lines = [];
  for (const [index, label] of labels.entries()) {
    if (!label.trim() && !prices[index]?.trim()) continue; // Ligne laissée vide.
    const quantity = parseQuantity(quantities[index] ?? "");
    const unitCents = parseSignedEuros(prices[index] ?? "");
    if (!label.trim() || quantity === null || unitCents === null) {
      const missing = !label.trim() ? "la désignation" : quantity === null ? "la quantité" : "le prix";
      return `Ligne ${index + 1} : vérifiez ${missing}.`;
    }
    lines.push({ code: codes[index]?.trim().slice(0, 40) || undefined, label: label.trim(), quantity, unitCents });
  }
  return lines.length ? lines : "Ajoutez au moins une ligne.";
}

/** L'identité du garage apparaît aussi sur ses pages légales. */
function refreshIssuer() {
  revalidatePath("/mentions-legales");
  revalidatePath(TERMS_PATH);
}

/** À la première facture, le garage confirme d'une case l'identité relevée au registre. Rend ce qui bloque, sinon rien. */
async function confirmIdentity(form: FormData, site: Site): Promise<AdminResult | null> {
  if (await db.issuer.count({ where: { site } })) return null;
  if (!KNOWN_ISSUERS[site].capital) {
    return { ok: false, message: `Ajoutez d'abord le capital de ${KNOWN_ISSUERS[site].legalName} dans Réglages.`, errors: { identity: "Capital manquant" } };
  }
  if (form.get("identity") !== "on") {
    return { ok: false, message: "Confirmez d'abord l'identité du garage.", errors: { identity: "Cochez pour confirmer, ou corrigez" } };
  }
  await db.issuer.createMany({ data: [{ site, ...KNOWN_ISSUERS[site] }], skipDuplicates: true });
  refreshIssuer();
  return null;
}

/** Depuis la fiche d'une voiture : le travail est terminé, facturé et envoyé d'un seul geste. */
export async function billAppointment(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const lines = readLines(form);
  if (typeof lines === "string") return { ok: false, message: lines };
  const appointment = await db.appointment.findUnique({
    where: { id: field(form, "appointmentId") },
    include: { customer: true },
  });
  if (!appointment || (appointment.status !== "CONFIRME" && appointment.status !== "TERMINE")) {
    refresh();
    return { ok: false, message: "Ce rendez-vous a changé entre-temps, rien n'est facturé." };
  }
  const { customer } = appointment;
  const parsed = invoiceSchema.safeParse({
    id: field(form, "id"),
    site: appointment.site,
    customerId: customer.id,
    orderId: "",
    appointmentId: appointment.id,
    buyerName: customer.company || customer.name,
    buyerAddress: customer.address,
    buyerEmail: field(form, "buyerEmail").trim(),
    buyerSiren: customer.siren,
    vehicle: appointment.vehicle,
    plate: appointment.plate,
    vin: "",
    firstRegistration: "",
    paymentMethod: field(form, "paymentMethod"),
    depositCents: 0,
    // Un travail fini en avance porte la date du jour, jamais une date après la facture.
    serviceDate: [toParisInput(appointment.scheduledAt ?? new Date()), toParisInput(new Date())].sort()[0].slice(0, 10),
    lines,
  });
  if (!parsed.success) return { ok: false, message: "Vérifiez les champs signalés.", errors: fieldErrors(parsed.error) };
  const unconfirmed = await confirmIdentity(form, appointment.site);
  if (unconfirmed) return unconfirmed;

  let invoice;
  try {
    invoice = await createInvoice(parsed.data);
  } catch (error) {
    if (error instanceof InvoiceError) return { ok: false, message: error.message };
    throw error;
  }
  const { buyerEmail } = parsed.data;
  if (buyerEmail && !customer.email) {
    await db.customer.update({ where: { id: customer.id }, data: { email: buyerEmail } });
  }
  const sent = buyerEmail && !invoice.sentAt ? await sendInvoice(invoice.id) : null;
  refresh();
  return { ok: true, message: [`Facture ${invoice.number} créée.`, sent?.message].filter(Boolean).join(" ") };
}

export async function submitInvoice(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const lines = readLines(form);
  if (typeof lines === "string") return { ok: false, message: lines };

  const parsed = invoiceSchema.safeParse({
    ...Object.fromEntries(
      ["id", "site", "customerId", "orderId", "appointmentId", "buyerName", "buyerAddress", "buyerEmail", "buyerSiren",
        "vehicle", "plate", "vin", "firstRegistration", "paymentMethod", "serviceDate"].map((name) => [name, field(form, name)]),
    ),
    depositCents: field(form, "depositCents").trim() ? parseEuros(field(form, "depositCents")) : 0,
    lines,
  });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez les champs signalés.", errors: fieldErrors(parsed.error) };
  }
  const unconfirmed = await confirmIdentity(form, parsed.data.site);
  if (unconfirmed) return unconfirmed;

  let invoice;
  try {
    invoice = await createInvoice(parsed.data);
  } catch (error) {
    if (error instanceof InvoiceError) return { ok: false, message: error.message };
    throw error;
  }
  // Les coordonnées complétées ici resservent à la prochaine visite.
  const { customerId, buyerAddress, buyerEmail } = parsed.data;
  if (customerId) {
    await db.customer.updateMany({
      where: { id: customerId },
      data: { address: buyerAddress || undefined, email: buyerEmail || undefined },
    });
  }
  let failed = false;
  if (field(form, "send") === "oui" && !invoice.sentAt) failed = !(await sendInvoice(invoice.id)).ok;
  refresh();
  return goTo(`/admin/factures/${invoice.id}${failed ? "?envoi=echec" : ""}`);
}

const sentenceSchema = z.object({ site: siteSchema, text: z.string().trim().min(5).max(1000), buyer: z.string().max(200) });
const AI_PER_HOUR = 120;

/**
 * Lit une phrase et propose de quoi remplir le formulaire. N'enregistre rien et ne crée aucune facture.
 * `buyer` : le client dont la fiche est déjà ouverte, sinon vide.
 */
export async function readInvoiceSentence(input: { site: Site; text: string; buyer: string }): Promise<{ draft: InvoiceDraft } | { ok: false; message: string }> {
  await requireAdmin();
  const parsed = sentenceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Décrivez la facture en une ou deux phrases." };
  if (!isAiReady()) return { ok: false, message: "L'IA n'est pas reliée. Remplissez le formulaire à la main." };
  if (!(await consume("facture-ia", AI_PER_HOUR, 3600))) return { ok: false, message: "Trop de demandes en une heure. Remplissez le formulaire à la main." };
  const { site, text, buyer } = parsed.data;
  const today = toParisInput(new Date()).slice(0, 10);
  const issuer = await db.issuer.findUnique({ where: { site }, select: { vatExempt: true } });
  try {
    const spoken = await askJson(draftInstructions(today), text, spokenSchema);
    const draft = checkDraft(spoken, text, { today, vatExempt: (issuer ?? KNOWN_ISSUERS[site]).vatExempt });
    if (!buyer) return { draft };
    // La fiche ouverte garde son nom : mélanger deux clients enverrait la facture de l'un à l'autre.
    const { buyerName, ...fields } = draft.fields;
    if (spoken.buyerName.trim() && !(buyerName && sameBuyer(buyer, buyerName))) {
      return { ok: false, message: `Cette facture est ouverte pour ${buyer}. Pour un autre client, repartez d'une nouvelle facture.` };
    }
    return { draft: { ...draft, fields, missing: draft.missing.filter((name) => name !== "le nom du client") } };
  } catch (error) {
    return { ok: false, message: explainAiError(error, "remplissez le formulaire à la main") };
  }
}

export async function resendInvoice(id: string): Promise<AdminResult> {
  await requireAdmin();
  const result = await sendInvoice(id);
  refresh();
  return result;
}

/** Facture imprimée et donnée au comptoir : elle n'attend plus d'envoi. */
export async function handInvoice(id: string): Promise<AdminResult> {
  await requireAdmin();
  await db.invoice.updateMany({ where: { id, kind: "FACTURE", handedAt: null }, data: { handedAt: new Date() } });
  refresh();
  return { ok: true, message: "Notée remise en main propre" };
}

/** L'argent est arrivé, ou c'était une erreur de clic. */
export async function settleInvoice(id: string, paidBy: string | null): Promise<AdminResult> {
  await requireAdmin();
  const method = PAYMENT_METHODS.find((value) => value === paidBy);
  if (paidBy && !method) return { ok: false, message: "Moyen de paiement inconnu." };
  const { count } = await db.invoice.updateMany({
    where: { id, kind: "FACTURE", creditedById: null, paidAt: method ? null : { not: null } },
    data: { paidAt: method ? new Date() : null, paidBy: method ?? "" },
  });
  refresh();
  if (!count) return { ok: false, message: "Cette facture a changé entre-temps, rien n'est modifié." };
  return { ok: true, message: method ? "Facture encaissée" : "Facture de nouveau à encaisser" };
}

export async function cancelInvoice(id: string): Promise<AdminResult> {
  await requireAdmin();
  let credit;
  try {
    credit = await creditInvoice(id);
  } catch (error) {
    if (error instanceof InvoiceError) return { ok: false, message: error.message };
    throw error;
  }
  refresh();
  return goTo(`/admin/factures/${credit.id}`);
}

export async function saveIssuer(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const site = siteSchema.parse(field(form, "site"));
  const parsed = issuerSchema.safeParse({
    ...Object.fromEntries(
      ["legalName", "legalForm", "capital", "siren", "rcs", "vatNumber", "headOffice", "insurance", "paymentTerms",
        "siret", "ape", "phone", "email", "invoiceNote"].map(
        (name) => [name, field(form, name)],
      ),
    ),
    vatExempt: form.get("vatExempt") === "on",
  });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez les champs signalés.", errors: fieldErrors(parsed.error) };
  }
  await db.issuer.upsert({ where: { site }, update: parsed.data, create: { site, ...parsed.data } });
  refresh();
  refreshIssuer();
  return { ok: true, message: "Les prochaines factures porteront ces informations" };
}
