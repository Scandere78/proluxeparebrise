"use server";

import { after } from "next/server";
import { revalidateTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/catalog";
import { db } from "@/lib/db";
import { retryOnDuplicate } from "@/lib/duplicate";
import { allowVisitor } from "@/lib/rate-limit";
import { OutOfStockError, placeOrder } from "@/lib/orders";
import {
  appointmentSchema,
  cartIdsSchema,
  fieldErrors,
  orderSchema,
  type FieldErrors,
} from "@/lib/validation";

export type FormResult =
  | { status: "idle" }
  | { status: "sent"; reference?: string }
  | { status: "error"; message: string; errors?: FieldErrors };

const TOO_MANY = "Trop d'envois en peu de temps. Réessayez dans quelques minutes, ou appelez l'atelier.";
const FAILED = "L'envoi n'a pas abouti. Réessayez, ou appelez l'atelier.";
const CHECK = "Vérifiez les champs signalés.";

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

/** Champ caché aux humains : s'il est rempli, c'est un robot, à qui l'on répond comme si tout allait bien. */
const isBot = (form: FormData) => field(form, "site_web") !== "";

export async function requestAppointment(_: FormResult, form: FormData): Promise<FormResult> {
  if (isBot(form)) return { status: "sent" };

  const parsed = appointmentSchema.safeParse({
    site: field(form, "site"),
    name: field(form, "name"),
    phone: field(form, "phone"),
    email: field(form, "email"),
    service: field(form, "service"),
    plate: field(form, "plate"),
    insurer: field(form, "insurer"),
    preferredDate: field(form, "preferredDate"),
    message: field(form, "message"),
  });
  if (!parsed.success) return { status: "error", message: CHECK, errors: fieldErrors(parsed.error) };

  try {
    if (!(await allowVisitor("rendez-vous", 5, 600))) return { status: "error", message: TOO_MANY };
    const { name, phone, email, preferredDate, ...rest } = parsed.data;
    await retryOnDuplicate(() =>
      db.appointment.create({
        data: {
          ...rest,
          contactName: name,
          contactEmail: email,
          preferredDate: preferredDate ? new Date(preferredDate) : null,
          customer: {
            connectOrCreate: { where: { phone }, create: { phone, name, email } },
          },
        },
      }),
    );
    return { status: "sent" };
  } catch (error) {
    console.error("Demande de rendez-vous non enregistrée", error);
    return { status: "error", message: FAILED };
  }
}

export async function submitOrder(_: FormResult, form: FormData): Promise<FormResult> {
  if (isBot(form)) return { status: "sent" };

  let items: unknown = [];
  try {
    items = JSON.parse(field(form, "items"));
  } catch {
    // Laissé vide : le schéma répondra « Votre sélection est vide ».
  }
  const parsed = orderSchema.safeParse({
    name: field(form, "name"),
    phone: field(form, "phone"),
    email: field(form, "email"),
    message: field(form, "message"),
    withFitting: form.get("withFitting") === "on",
    items,
  });
  if (!parsed.success) return { status: "error", message: CHECK, errors: fieldErrors(parsed.error) };

  try {
    if (!(await allowVisitor("commande", 5, 600))) return { status: "error", message: TOO_MANY };
    const order = await placeOrder(parsed.data);
    after(() => revalidateTag(CATALOG_TAG));
    return { status: "sent", reference: String(order.number) };
  } catch (error) {
    if (error instanceof OutOfStockError) return { status: "error", message: error.message };
    console.error("Réservation non enregistrée", error);
    return { status: "error", message: FAILED };
  }
}

/** Le panier ne garde que des identifiants : noms, prix et stock viennent toujours du serveur. */
export async function readCart(ids: string[]) {
  const parsed = cartIdsSchema.safeParse(ids);
  if (!parsed.success || parsed.data.length === 0) return [];
  if (!(await allowVisitor("panier", 120, 60))) throw new Error("Trop de demandes");
  return db.product.findMany({
    where: { id: { in: parsed.data }, published: true },
    select: {
      id: true,
      slug: true,
      name: true,
      brand: true,
      priceCents: true,
      stock: true,
      images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
    },
  });
}
