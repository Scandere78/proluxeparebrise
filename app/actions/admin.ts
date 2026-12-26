"use server";

import { revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/catalog";
import { db } from "@/lib/db";
import { isUniqueError } from "@/lib/duplicate";
import { slugify } from "@/lib/format";
import { AppointmentStatus, OrderStatus } from "@/lib/generated/prisma/enums";
import { importProducts, previewProducts, type SeenStocks } from "@/lib/import-products";
import { OrderError, setOrderStatus } from "@/lib/orders";
import { createInvoiceFromOrder, InvoiceError, sendInvoice } from "@/lib/invoices";
import { fromParisInput, toParisInput } from "@/lib/paris-time";
import { freeSlug } from "@/lib/product-slug";
import { SETTINGS_TAG } from "@/lib/settings";
import { moveStock, StaleStockError } from "@/lib/stock";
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
  const refusal = await db.$transaction(async (tx) => {
    // Verrou de ligne : une facture en train de naître est vue avant d'annuler ou de rouvrir.
    await tx.$queryRaw`SELECT 1 FROM "Appointment" WHERE "id" = ${id} FOR UPDATE`;
    const leaves = status === "NOUVEAU" || status === "ANNULE";
    if (leaves && (await tx.invoice.count({ where: { appointmentId: id, kind: "FACTURE", creditedById: null } }))) {
      return "Ce rendez-vous est facturé. Annulez d'abord sa facture par un avoir.";
    }
    const { count } = await tx.appointment.updateMany({
      // La date de modification couvre aussi une voiture déplacée dans l'agenda pendant la saisie.
      where: { id, status: seen, updatedAt: seenAt },
      data: {
        status,
        scheduledAt,
        durationMin,
        vehicle: field(form, "vehicle").trim().slice(0, 80),
        plate: normalizePlate(field(form, "plate")).slice(0, 12),
        adminNote: field(form, "adminNote").slice(0, 1000),
      },
    });
    return count ? null : "Ce rendez-vous a changé entre-temps, rien n'a été modifié. Vérifiez sa date et son statut.";
  });
  refresh();
  if (refusal) return failure(refusal);
  return { ok: true, message: "Enregistré" };
}

/** Un client au téléphone ou au comptoir : le rendez-vous se pose directement au calendrier. */
export async function createAppointment(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const parsed = manualAppointmentSchema.safeParse(
    Object.fromEntries(
      ["site", "service", "name", "phone", "vehicle", "plate", "scheduledAt", "durationMin", "adminNote"].map(
        (name) => [name, field(form, name)],
      ),
    ),
  );
  if (!parsed.success) return failure("Vérifiez les champs signalés.", fieldErrors(parsed.error));
  const { name, phone, scheduledAt, ...rest } = parsed.data;
  await db.appointment.create({
    data: {
      ...rest,
      status: "CONFIRME",
      contactName: name,
      scheduledAt,
      customer: { connectOrCreate: { where: { phone }, create: { phone, name } } },
    },
  });
  refresh();
  redirect(`/admin/calendrier?jour=${toParisInput(scheduledAt).slice(0, 10)}`);
}

const STALE_STOCK = "Une réservation vient de changer ce stock. Rechargez la page.";

export async function saveProduct(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const id = field(form, "id");
  const values = Object.fromEntries(
    ["name", "brand", "reference", "description", "condition", "priceCents", "beforeCents", "stock",
      "categoryId", "width", "height", "diameter", "loadSpeed", "season"].map((name) => [name, field(form, name)]),
  );
  const parsed = productSchema.safeParse({ ...values, published: field(form, "published") === "oui" });
  if (!parsed.success) return failure("Vérifiez les champs signalés.", fieldErrors(parsed.error));

  let savedId = id;
  try {
    if (id) {
      // L'adresse de la fiche ne change pas avec le nom : les liens partagés restent bons.
      const { stock, ...data } = parsed.data;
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
      const { reference } = parsed.data;
      const taken = reference && (await db.product.count({ where: { reference, NOT: { id } } }));
      return taken
        ? failure("Cette référence existe déjà.", { reference: "Déjà utilisée" })
        : failure("Un produit du même nom vient d'être créé. Enregistrez de nouveau.");
    }
    throw error;
  }
  revalidateTag(CATALOG_TAG);
  refresh();
  if (!id) redirect(`/admin/produits/${savedId}?nouveau=1`);
  return { ok: true, message: "Enregistré" };
}

export async function deleteProduct(id: string) {
  await requireAdmin();
  await db.product.delete({ where: { id } });
  revalidateTag(CATALOG_TAG);
  refresh();
  redirect("/admin/produits");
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

export async function createCategory(name: string): Promise<AdminResult & { id?: string }> {
  await requireAdmin();
  const clean = name.trim().slice(0, 60);
  const slug = slugify(clean);
  if (!slug) return failure("Donnez un nom au rayon.");
  const category = await db.category.upsert({
    where: { slug },
    update: {},
    create: { name: clean, slug, position: 100 },
  });
  refresh();
  return { ok: true, message: "Rayon prêt", id: category.id };
}

const MAX_CSV = 900_000;

export async function previewImport(source: string) {
  await requireAdmin();
  return previewProducts(source.slice(0, MAX_CSV));
}

export async function runImport(source: string, seen: SeenStocks): Promise<AdminResult> {
  await requireAdmin();
  try {
    const { total, updated } = await importProducts(source.slice(0, MAX_CSV), seen);
    revalidateTag(CATALOG_TAG);
    refresh();
    return { ok: true, message: `${total} produits enregistrés, dont ${updated} mis à jour.` };
  } catch (error) {
    if (error instanceof StaleStockError) {
      return failure("Un stock a changé depuis l'aperçu, rien n'est importé. Choisissez de nouveau le fichier.");
    }
    if (isUniqueError(error)) return failure("Deux références se ressemblent trop. Rien n'a été importé.");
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
  if (!id) redirect(`/admin/clients/${saved.id}`);
  return { ok: true, message: "Enregistré" };
}

/** Droit à l'effacement : tout part, sauf les factures, que la loi impose de garder. */
export async function deleteCustomer(id: string) {
  await requireAdmin();
  const active = await db.$transaction(async (tx) => {
    // Verrou de ligne : une réservation qui arrive maintenant est comptée, ou attend que la fiche soit partie.
    await tx.$queryRaw`SELECT 1 FROM "Customer" WHERE "id" = ${id} FOR UPDATE`;
    const count = await tx.order.count({ where: { customerId: id, status: { in: ["NOUVELLE", "PRETE"] } } });
    if (count === 0) await tx.customer.delete({ where: { id } });
    return count;
  });
  if (active > 0) return failure("Terminez ou annulez d'abord ses réservations en cours.");
  refresh();
  redirect("/admin/clients");
}

export async function saveSettings(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const site = siteSchema.parse(field(form, "site"));
  const parsed = settingsSchema.safeParse({
    ...Object.fromEntries(
      ["phone", "email", "addressLine", "city", "offerTitle", "offerText", "notice", "googleUrl", "googleRating",
        "googleCount", "rates"].map((name) => [name, field(form, name)]),
    ),
    hours: Array.from({ length: 7 }, (_, day) =>
      form.get(`open-${day}`) === "on" ? { open: field(form, `from-${day}`), close: field(form, `to-${day}`) } : null,
    ),
  });
  if (!parsed.success) return failure("Vérifiez les champs signalés.", fieldErrors(parsed.error));
  await db.siteSettings.upsert({ where: { site }, update: parsed.data, create: { site, ...parsed.data } });
  revalidateTag(SETTINGS_TAG);
  refresh();
  return { ok: true, message: "Le site est à jour" };
}
