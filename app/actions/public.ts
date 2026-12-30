"use server";

import { after } from "next/server";
import { revalidateTag } from "next/cache";
import { holdSlot, minutesFor, SlotTakenError } from "@/lib/booking";
import { CATALOG_TAG } from "@/lib/catalog";
import { db } from "@/lib/db";
import { retryOnDuplicate } from "@/lib/duplicate";
import type { Prisma } from "@/lib/generated/prisma/client";
import { tellAppointment, tellGarageOfRequest, tellOrder } from "@/lib/notify";
import { OutOfStockError, placeOrder } from "@/lib/orders";
import { dropUnopened, openCheckout, settleStalePayments } from "@/lib/payments";
import { allowEmail, allowVisitor } from "@/lib/rate-limit";
import { orderPath, trackingPath } from "@/lib/sites";
import { isPaymentReady } from "@/lib/stripe";
import {
  appointmentSchema,
  cartIdsSchema,
  fieldErrors,
  orderSchema,
  type FieldErrors,
} from "@/lib/validation";

export type FormResult =
  | { status: "idle" }
  /// Page à ouvrir ensuite : le suivi, ou la page de paiement de Stripe.
  /// `resume` : la commande qui attend son paiement, si le client revient en arrière.
  | { status: "sent"; goTo?: string; resume?: string }
  | { status: "error"; message: string; errors?: FieldErrors };

const TOO_MANY = "Trop d'envois en peu de temps. Réessayez dans quelques minutes, ou appelez l'atelier.";
const FAILED = "L'envoi n'a pas abouti. Réessayez, ou appelez l'atelier.";
const CHECK = "Vérifiez les champs signalés.";
const TAKEN = "Ce créneau vient d'être pris. Choisissez-en un autre.";
const NO_PAYMENT = "La page de paiement ne s'est pas ouverte. Rien n'est débité. Réessayez, ou payez à l'atelier.";

const WAITING = "Vous avez déjà plusieurs demandes en attente. Appelez l'atelier, on regarde ensemble.";
const DAY = 86_400;
const MONTH_MS = 30 * DAY * 1000;

/** Personne ne remplit l'agenda, le rayon ou la boîte mail d'un autre, même lentement. */
const allowForm = async (action: string, email: string) =>
  (await allowVisitor(action, 10, 600)) && (await allowVisitor(`${action}-jour`, 40, DAY)) && (!email || (await allowEmail("mail", email, 8, DAY)));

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
    slot: field(form, "slot"),
    loanWanted: form.get("loanWanted") === "on",
    byWriting: form.get("byWriting") === "on",
    message: field(form, "message"),
  });
  if (!parsed.success) return { status: "error", message: CHECK, errors: fieldErrors(parsed.error) };
  if (form.get("picking") && !parsed.data.slot) return { status: "error", message: CHECK, errors: { slot: "Choisissez une heure" } };

  try {
    const { name, phone, email, slot, ...rest } = parsed.data;
    if (!(await allowForm("rendez-vous", email))) return { status: "error", message: TOO_MANY };
    const waiting = await db.appointment.count({ where: { customer: { phone }, status: "NOUVEAU", createdAt: { gt: new Date(Date.now() - MONTH_MS) } } });
    if (waiting >= 4) return { status: "error", message: WAITING };
    const durationMin = minutesFor(rest.site, rest.service);
    let created: { id: string; token: string } | undefined;
    const save = async (tx: Prisma.TransactionClient, scheduledAt: Date | null) => {
      created = await tx.appointment.create({
        data: {
          ...rest,
          durationMin,
          scheduledAt,
          contactName: name,
          contactEmail: email,
          customer: { connectOrCreate: { where: { phone }, create: { phone, name, email } } },
        },
        select: { id: true, token: true },
      });
    };
    await retryOnDuplicate(() =>
      slot && durationMin ? holdSlot(rest.site, slot, durationMin, save) : db.$transaction((tx) => save(tx, null)),
    );
    const { id, token } = created!;
    after(() => Promise.allSettled([tellAppointment(id, "asked"), tellGarageOfRequest(id)]));
    return { status: "sent", goTo: trackingPath(rest.site, token) };
  } catch (error) {
    if (error instanceof SlotTakenError) return { status: "error", message: TAKEN, errors: { slot: TAKEN } };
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
    payNow: field(form, "payment") === "ligne",
    terms: form.get("terms") === "on",
    items,
  });
  if (!parsed.success) return { status: "error", message: CHECK, errors: fieldErrors(parsed.error) };

  try {
    if (!(await allowForm("commande", parsed.data.email))) return { status: "error", message: TOO_MANY };
    const waiting = await db.order.count({ where: { customer: { phone: parsed.data.phone }, status: { in: ["PAIEMENT", "NOUVELLE"] }, paidAt: null } });
    if (waiting >= 4) return { status: "error", message: WAITING };
    // Les clés Stripe ont pu être retirées pendant que la page était ouverte.
    if (parsed.data.payNow && !isPaymentReady()) return { status: "error", message: NO_PAYMENT };
    const order = await placeOrder(parsed.data);
    after(async () => {
      if (!parsed.data.payNow) await tellOrder(order.id, "placed");
      await settleStalePayments();
      revalidateTag(CATALOG_TAG);
    });
    if (!parsed.data.payNow) return { status: "sent", goTo: orderPath(order.token) };
    try {
      return { status: "sent", goTo: await openCheckout(order.id), resume: orderPath(order.token) };
    } catch (error) {
      console.error("Page de paiement non ouverte", error);
      await dropUnopened(order.id);
      return { status: "error", message: NO_PAYMENT };
    }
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
    where: { id: { in: parsed.data }, published: true, category: { site: "CENTRALE" } },
    select: {
      id: true,
      slug: true,
      name: true,
      brand: true,
      priceCents: true,
      stock: true,
      width: true,
      height: true,
      diameter: true,
      images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
    },
  });
}
