"use server";

import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { goTo } from "@/lib/admin/go-to";
import { ORDER_TO_REFUND } from "@/lib/admin/list";
import { requireAdmin } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/catalog";
import { db } from "@/lib/db";
import { isUniqueError } from "@/lib/duplicate";
import { slugify } from "@/lib/format";
import { AppointmentStatus, OrderStatus } from "@/lib/generated/prisma/enums";
import { tellAppointment, tellOrder } from "@/lib/notify";
import { dropTakenLoan } from "@/lib/loans";
import { importProducts, previewProducts, type SeenStocks } from "@/lib/import-products";
import { OrderError, setOrderStatus } from "@/lib/orders";
import { createInvoiceFromOrder, InvoiceError, sendInvoice } from "@/lib/invoices";
import { fromParisInput, parisBounds, toParisInput } from "@/lib/paris-time";
import { freeSlug } from "@/lib/product-slug";
import { SETTINGS_TAG } from "@/lib/settings";
import { SITES, type Shop } from "@/lib/sites";
import { moveStock, StaleStockError } from "@/lib/stock";
import { canWithdraw } from "@/lib/terms";
import {
  customerSchema,
  fieldErrors,
  normalizePlate,
  manualAppointmentSchema,
  productSchema,
  settingsSchema,
  siteSchema,
  type FieldErrors,
} from "@/lib/validation";
import { refresh } from "@/lib/admin/refresh";

export type AdminResult = {
  ok: boolean;
  message: string;
  errors?: FieldErrors;
  /// Réponses possibles quand l'atelier doit trancher : la valeur revient dans le champ « choice ».
  choices?: { value: string; label: string }[];
  /// Page à ouvrir ensuite : voir lib/admin/go-to.ts.
  goTo?: string;
};

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const failure = (message: string, errors?: FieldErrors): AdminResult => ({ ok: false, message, errors });

export async function updateOrder(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const id = field(form, "id");
  const wanted = field(form, "invoice") === "oui" ? "RETIREE" : field(form, "status");
  const status = Object.values(OrderStatus).find((value) => value === wanted);
  if (wanted && !status) return failure("Statut inconnu.");
  try {
    // Sans statut, on enregistre seulement la note.
    if (status) await setOrderStatus(id, status, field(form, "seenStatus"));
    await db.order.update({ where: { id }, data: { adminNote: field(form, "adminNote").slice(0, 1000) } });
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    refresh();
    return failure(error.message);
  }
  revalidateTag(CATALOG_TAG);
  refresh();
  if (status === "PRETE") return { ok: true, message: `Commande prête. ${(await tellOrder(id, "ready")).message}` };
  if (status === "ANNULEE") return { ok: true, message: `Annulée. ${(await tellOrder(id, "cancelled")).message}` };
  if (form.get("invoice") !== "oui") return { ok: true, message: "Enregistré" };

  // La commande est retirée quoi qu'il arrive à la facture : on dit précisément ce qui reste à faire.
  try {
    const invoice = await createInvoiceFromOrder(id);
    const sent = await sendInvoice(invoice.id);
    refresh();
    return { ok: sent.ok, message: `Facture ${invoice.number} créée. ${sent.message}` };
  } catch (error) {
    if (error instanceof InvoiceError) return failure(`Commande retirée. ${error.message}`);
    throw error;
  }
}

export async function updateAppointment(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const wanted = field(form, "status");
  const status = Object.values(AppointmentStatus).find((value) => value === wanted);
  const id = field(form, "id");
  const durationMin = Number(field(form, "durationMin"));
  if (!Number.isInteger(durationMin) || durationMin < 15 || durationMin > 600) return failure("Durée invalide.");
  const when = field(form, "scheduledAt");
  const scheduledAt = when ? fromParisInput(when) : null;
  if (when && !scheduledAt) return failure("Date illisible.");
  const seen = Object.values(AppointmentStatus).find((value) => value === field(form, "seenStatus"));
  const seenAt = new Date(field(form, "seenAt"));
  if (!seen || Number.isNaN(seenAt.getTime()) || (wanted && !status)) return failure("Statut inconnu.");
  if ((status ?? seen) === "CONFIRME" && !scheduledAt) return failure("Indiquez la date et l'heure pour confirmer.");
  let dateChanged = false;
  const refusal = await db.$transaction(async (tx) => {
    // Verrou de ligne : une facture en train de naître est vue avant d'annuler ou de rouvrir.
    await tx.$queryRaw`SELECT 1 FROM "Appointment" WHERE "id" = ${id} FOR UPDATE`;
    const leaves = status === "NOUVEAU" || status === "ANNULE";
    if (leaves && (await tx.invoice.count({ where: { appointmentId: id, kind: "FACTURE", creditedById: null } }))) {
      return "Ce rendez-vous est facturé. Annulez d'abord sa facture par un avoir.";
    }
    const before = await tx.appointment.findUnique({ where: { id }, select: { scheduledAt: true } });
    dateChanged = scheduledAt?.getTime() !== before?.scheduledAt?.getTime();
    // Reportée ou rouverte, la voiture n'est plus à l'atelier.
    const postponed = scheduledAt !== null && scheduledAt > new Date() && scheduledAt.getTime() !== before?.scheduledAt?.getTime();
    const { count } = await tx.appointment.updateMany({
      // La date de modification couvre aussi une voiture déplacée dans l'agenda pendant la saisie.
      where: { id, status: seen, updatedAt: seenAt },
      data: {
        status,
        scheduledAt,
        durationMin,
        ...(leaves ? { startedAt: null, pickedUpAt: null } : postponed && { startedAt: null }),
        vehicle: field(form, "vehicle").trim().slice(0, 80),
        plate: normalizePlate(field(form, "plate")).slice(0, 12),
        adminNote: field(form, "adminNote").slice(0, 1000),
      },
    });
    return count ? null : "Ce rendez-vous a changé entre-temps, rien n'a été modifié. Vérifiez sa date et son statut.";
  });
  const loan = refusal || !dateChanged ? "" : await dropTakenLoan(id);
  refresh();
  if (refusal) return failure(refusal);
  // Le client apprend une confirmation, une nouvelle date ou une annulation sans qu'on ait à y penser.
  const confirmed = status === "CONFIRME" || (!status && seen === "CONFIRME" && dateChanged);
  if (!confirmed && status !== "ANNULE") return { ok: true, message: `Enregistré.${loan}` };
  const told = await tellAppointment(id, confirmed ? "date" : "cancelled");
  refresh();
  return { ok: true, message: `${confirmed ? "Confirmé" : "Annulé"}. ${told.message}${loan}` };
}

/** Une voiture au téléphone ou au comptoir : elle se pose au planning, ou le travail commence tout de suite. */
export async function createAppointment(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const startedAt = field(form, "start") === "oui" ? new Date() : null;
  const parsed = manualAppointmentSchema.safeParse({
    ...Object.fromEntries(
      ["site", "service", "name", "phone", "email", "vehicle", "plate", "scheduledAt", "durationMin", "adminNote"].map(
        (name) => [name, field(form, name)],
      ),
    ),
    ...(startedAt && { scheduledAt: toParisInput(startedAt) }),
  });
  if (!parsed.success) return failure("Vérifiez les champs signalés.", fieldErrors(parsed.error));
  const { name, phone, email, scheduledAt, ...rest } = parsed.data;
  const { id } = await db.appointment.create({
    data: {
      ...rest,
      status: "CONFIRME",
      contactName: name,
      contactEmail: email,
      scheduledAt,
      startedAt,
      customer: { connectOrCreate: { where: { phone }, create: { phone, name, email } } },
    },
  });
  // Une fiche déjà remplie ne change pas seule ; une fiche sans e-mail se complète.
  if (email) await db.customer.updateMany({ where: { phone, email: "" }, data: { email } });
  refresh();
  if (!startedAt && email) after(() => tellAppointment(id, "date"));
  const { dayStart, dayEnd } = parisBounds();
  if (scheduledAt >= dayStart && scheduledAt < dayEnd) return goTo("/admin/jour");
  return goTo(`/admin/calendrier?jour=${toParisInput(scheduledAt).slice(0, 10)}`);
}

const STALE_STOCK = "Une réservation vient de changer ce stock. Rechargez la page.";

export async function saveProduct(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const id = field(form, "id");
  const values = Object.fromEntries(
    ["name", "brand", "reference", "barcode", "description", "condition", "priceCents", "beforeCents", "stock",
      "categoryId", "width", "height", "diameter", "loadSpeed", "season", "labelFuel", "labelWet", "labelNoise",
      "labelNoiseDb", "eprelId"].map((name) => [name, field(form, name)]),
  );
  const parsed = productSchema.safeParse({
    ...values,
    labelSnow: form.get("labelSnow") === "on",
    published: field(form, "published") === "oui",
  });
  if (!parsed.success) return failure("Vérifiez les champs signalés.", fieldErrors(parsed.error));

  let savedId = id;
  try {
    if (id) {
      // L'adresse de la fiche ne change pas avec le nom : les liens partagés restent bons.
      const { stock, ...data } = parsed.data;
      // Un code scanné au rangement pendant que la fiche était ouverte n'est pas effacé.
      if ((data.barcode ?? "") === field(form, "barcodeSeen")) delete data.barcode;
      await db.$transaction(async (tx) => {
        await tx.product.update({ where: { id }, data });
        await moveStock(tx, id, Number(field(form, "stockSeen")), stock);
      });
    } else {
      const slug = await freeSlug([parsed.data.brand, parsed.data.name].join(" "));
      savedId = (await db.product.create({ data: { ...parsed.data, slug }, select: { id: true } })).id;
    }
  } catch (error) {
    if (error instanceof StaleStockError) {
      refresh();
      return failure("Une réservation vient de changer ce stock, rien n'est enregistré. Vérifiez le stock affiché, puis recommencez.");
    }
    if (isUniqueError(error)) {
      const { reference, barcode } = parsed.data;
      if (barcode && (await db.product.count({ where: { barcode, NOT: { id } } }))) {
        return failure("Ce code-barres est déjà celui d'un autre produit.", { barcode: "Déjà utilisé" });
      }
      const taken = reference && (await db.product.count({ where: { reference, NOT: { id } } }));
      return taken
        ? failure("Cette référence existe déjà.", { reference: "Déjà utilisée" })
        : failure("Un produit du même nom vient d'être créé. Enregistrez de nouveau.");
    }
    throw error;
  }
  revalidateTag(CATALOG_TAG);
  refresh();
  if (!id) return goTo(`/admin/produits/${savedId}?nouveau=1`);
  return { ok: true, message: "Enregistré" };
}

export async function deleteProduct(id: string) {
  await requireAdmin();
  await db.product.delete({ where: { id } });
  revalidateTag(CATALOG_TAG);
  refresh();
  return goTo("/admin/produits");
}

export async function setStock(id: string, seen: number, stock: number): Promise<AdminResult> {
  await requireAdmin();
  if (!Number.isInteger(stock) || stock < 0 || stock > 9999) return failure("Quantité invalide");
  try {
    await moveStock(db, id, seen, stock);
  } catch (error) {
    if (error instanceof StaleStockError) return failure(STALE_STOCK);
    throw error;
  }
  revalidateTag(CATALOG_TAG);
  refresh();
  return { ok: true, message: "Stock à jour" };
}

/** Change le prix d'un article, s'il vaut encore ce que l'atelier avait à l'écran. */
export async function setPrice(id: string, seen: number, cents: number): Promise<AdminResult> {
  await requireAdmin();
  if (!Number.isInteger(cents) || cents <= 0 || cents > 10_000_000) return failure("Prix invalide");
  const { count } = await db.product.updateMany({
    // Un prix barré doit rester au-dessus du prix payé.
    where: { id, priceCents: seen, OR: [{ beforeCents: null }, { beforeCents: { gt: cents } }] },
    data: { priceCents: cents },
  });
  if (!count) return failure("Ce prix a changé entre-temps, ou l'ancien prix barré est plus bas. Ouvrez la fiche.");
  revalidateTag(CATALOG_TAG);
  refresh();
  return { ok: true, message: "Prix à jour" };
}

export async function deleteImage(id: string) {
  await requireAdmin();
  await db.productImage.deleteMany({ where: { id } });
  revalidateTag(CATALOG_TAG);
  refresh();
}

/** La première photo est celle de la boutique. */
export async function makeCover(id: string) {
  await requireAdmin();
  const { productId } = await db.productImage.findUniqueOrThrow({ where: { id }, select: { productId: true } });
  const images = await db.productImage.findMany({
    where: { productId },
    orderBy: { position: "asc" },
    select: { id: true },
  });
  const order = [id, ...images.map((image) => image.id).filter((other) => other !== id)];
  await db.$transaction(
    order.map((imageId, position) => db.productImage.update({ where: { id: imageId }, data: { position } })),
  );
  revalidateTag(CATALOG_TAG);
  refresh();
}

export async function createCategory(name: string, site: Shop): Promise<AdminResult & { id?: string }> {
  await requireAdmin();
  const clean = name.trim().slice(0, 60);
  const slug = slugify(clean);
  if (!slug) return failure("Donnez un nom au rayon.");
  const category = await db.category.upsert({
    where: { slug },
    update: {},
    create: { name: clean, slug, site: z.enum(["CENTRALE", "PIECES"]).parse(site), position: 100 },
  });
  refresh();
  return { ok: true, message: "Rayon prêt", id: category.id };
}

/** Un rayon passé dans l'autre boutique emmène ses articles. */
export async function setCategoryShop(id: string, site: Shop): Promise<AdminResult> {
  await requireAdmin();
  const { name } = await db.category.update({ where: { id: z.string().max(40).parse(id) }, data: { site: z.enum(["CENTRALE", "PIECES"]).parse(site) } });
  revalidateTag(CATALOG_TAG);
  refresh();
  return { ok: true, message: `${name} : ${SITES[site].name}` };
}

const MAX_CSV = 900_000;

export async function previewImport(source: string) {
  await requireAdmin();
  return previewProducts(source.slice(0, MAX_CSV));
}

export async function runImport(source: string, seen: SeenStocks, keepCounted: boolean): Promise<AdminResult> {
  await requireAdmin();
  try {
    const { total, updated, skipped } = await importProducts(source.slice(0, MAX_CSV), seen, keepCounted);
    revalidateTag(CATALOG_TAG);
    refresh();
    return { ok: true, message: `${total} produits enregistrés, dont ${updated} mis à jour.${skipped ? ` Lignes écartées : ${skipped}.` : ""}` };
  } catch (error) {
    if (error instanceof StaleStockError) {
      return failure("Un stock a changé depuis l'aperçu, rien n'est importé. Choisissez de nouveau le fichier.");
    }
    if (isUniqueError(error)) return failure("Une référence ou un code-barres est déjà celui d'un autre produit. Rien n'a été importé.");
    throw error;
  }
}

export async function saveCustomer(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const parsed = customerSchema.safeParse(
    Object.fromEntries(
      ["name", "phone", "email", "address", "company", "siren", "note"].map((name) => [name, field(form, name)]),
    ),
  );
  if (!parsed.success) return failure("Vérifiez les champs signalés.", fieldErrors(parsed.error));
  const id = field(form, "id");
  let saved;
  try {
    saved = id
      ? await db.customer.update({ where: { id }, data: parsed.data })
      : await db.customer.create({ data: parsed.data });
  } catch (error) {
    if (isUniqueError(error)) return failure("Ce téléphone est déjà celui d'un autre client.", { phone: "Déjà utilisé" });
    throw error;
  }
  refresh();
  if (!id) return goTo(`/admin/clients/${saved.id}`);
  return { ok: true, message: "Enregistré" };
}

/** Droit à l'effacement : tout part, sauf les factures, que la loi impose de garder. */
export async function deleteCustomer(id: string) {
  await requireAdmin();
  const active = await db.$transaction(async (tx) => {
    // Verrou de ligne : une réservation qui arrive maintenant est comptée, ou attend que la fiche soit partie.
    await tx.$queryRaw`SELECT 1 FROM "Customer" WHERE "id" = ${id} FOR UPDATE`;
    const orders = await tx.order.findMany({ where: { customerId: id } });
    if (orders.some(({ status }) => ["PAIEMENT", "NOUVELLE", "PRETE"].includes(status))) return "Terminez ou annulez d'abord ses réservations en cours.";
    // La preuve du paiement et des conditions acceptées part avec la fiche : on la garde tant qu'elle peut servir.
    if (await tx.order.count({ where: { customerId: id, ...ORDER_TO_REFUND } })) return "Remboursez d'abord sa commande.";
    if (orders.some((order) => canWithdraw(order))) return "Il peut encore renoncer à une commande payée en ligne. Attendez la fin des quatorze jours.";
    if (await tx.appointment.count({ where: { customerId: id, status: { in: ["NOUVEAU", "CONFIRME"] } } })) return "Terminez ou annulez d'abord ses rendez-vous.";
    await tx.customer.delete({ where: { id } });
    return null;
  });
  if (active) return failure(active);
  refresh();
  return goTo("/admin/clients");
}

export async function saveSettings(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const site = siteSchema.parse(field(form, "site"));
  const parsed = settingsSchema.safeParse({
    ...Object.fromEntries(
      ["phone", "email", "addressLine", "city", "offerTitle", "offerText", "notice", "googleUrl", "googleRating",
        "googleCount", "rates", "bays", "mediator", "mediatorUrl"].map((name) => [name, field(form, name)]),
    ),
    openHolidays: form.get("openHolidays") === "on",
    closedDays: [...new Set(form.getAll("closedDay").map(String))].sort(),
    hours: Array.from({ length: 7 }, (_, day) => {
      if (form.get(`open-${day}`) !== "on") return null;
      const pause = { from: field(form, `pause-from-${day}`), to: field(form, `pause-to-${day}`) };
      return { open: field(form, `from-${day}`), close: field(form, `to-${day}`), ...((pause.from || pause.to) && { pause }) };
    }),
  });
  if (!parsed.success) return failure("Vérifiez les champs signalés.", fieldErrors(parsed.error));
  await db.siteSettings.upsert({ where: { site }, update: parsed.data, create: { site, ...parsed.data } });
  revalidateTag(SETTINGS_TAG);
  refresh();
  return { ok: true, message: "Le site est à jour" };
}
