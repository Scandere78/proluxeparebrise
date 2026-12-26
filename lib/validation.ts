import { z } from "zod";
import { fromParisInput, toParisInput } from "@/lib/paris-time";
import { isSiren } from "@/lib/siren";
import { SERVICES } from "@/lib/sites";

/** 06 12 34 56 78, +33 6…, 0033 6… deviennent tous +33612345678. */
export function normalizePhone(value: string): string | null {
  const digits = value.replace(/[\s.\-()]/g, "").replace(/^00/, "+");
  const local = digits.replace(/^\+33\(?0?\)?/, "0");
  return /^0[1-9]\d{8}$/.test(local) ? `+33${local.slice(1)}` : null;
}

/** « ab 123 cd » devient AB-123-CD. Une plaque ancienne ou étrangère reste telle quelle, en majuscules. */
export function normalizePlate(value: string) {
  const plate = value.trim().toUpperCase();
  const siv = /^([A-Z]{2})[\s-]*(\d{3})[\s-]*([A-Z]{2})$/.exec(plate);
  return siv ? siv.slice(1).join("-") : plate;
}

const text = (max: number) => z.string().trim().max(max, `${max} caractères au maximum`);

const phone = z.string().transform((value, ctx) => {
  const normalized = normalizePhone(value);
  if (normalized) return normalized;
  ctx.addIssue({ code: "custom", message: "Numéro français à 10 chiffres" });
  return z.NEVER;
});

const optionalEmail = z.union([z.literal(""), z.email("Adresse e-mail incomplète").max(160)]);

const contactFields = {
  name: text(80).min(2, "Indiquez votre nom"),
  phone,
  email: optionalEmail,
  message: text(1000),
};

export const siteSchema = z.enum(["PROLUXE", "CENTRALE"]);

export const appointmentSchema = z
  .object({
    ...contactFields,
    site: siteSchema,
    service: z.string(),
    plate: text(12).transform(normalizePlate),
    insurer: text(60),
    preferredDate: z.union([z.literal(""), z.iso.date("Date invalide")]),
  })
  .refine((v) => (SERVICES[v.site] as readonly string[]).includes(v.service), {
    path: ["service"],
    message: "Choisissez une prestation",
  })
  .refine((v) => !v.preferredDate || v.preferredDate >= toParisInput(new Date()).slice(0, 10), {
    path: ["preferredDate"],
    message: "Choisissez une date à venir",
  });

export const orderSchema = z.object({
  ...contactFields,
  withFitting: z.boolean(),
  items: z
    .array(z.object({ id: z.string().min(1).max(40), quantity: z.number().int().min(1).max(20) }))
    .min(1, "Votre sélection est vide")
    .max(30),
});

export const cartIdsSchema = z.array(z.string().min(1).max(40)).max(30);

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure au format 09:30");

export const hoursSchema = z
  .array(
    z
      .object({ open: time, close: time })
      .refine((v) => v.open < v.close, "La fermeture doit suivre l'ouverture")
      .nullable(),
  )
  .length(7);

/** « Pneu 10 à 19 pouces : 25 € » : le prix est ce qui suit le dernier deux-points. */
const RATE = /^\s*(\S.*?)\s*:\s*([^:]*\S)\s*$/;

export const parseRates = (rates: string) =>
  rates.split("\n").flatMap((line) => {
    const match = RATE.exec(line);
    return match ? [{ label: match[1], price: match[2] }] : [];
  });

export const settingsSchema = z.object({
  phone: phone.transform(formatPhone),
  email: z.email("Adresse e-mail incomplète").max(160),
  addressLine: text(120).min(3, "Indiquez l'adresse"),
  city: text(80).min(3, "Indiquez la ville"),
  hours: hoursSchema,
  offerTitle: text(60),
  offerText: text(160),
  notice: text(140),
  googleUrl: z.union([
    z.literal(""),
    z.url({ protocol: /^https$/, error: "Lien complet en https://" }).max(500),
  ]),
  googleRating: z.union([z.literal(""), z.string().regex(/^[1-5](,\d)?$/, "Exemple : 4,9")]),
  googleCount: z.coerce.number().int().min(0).max(100_000),
  rates: text(1500).refine((value) => value.split("\n").every((line) => !line.trim() || RATE.test(line)), {
    error: "Une ligne par prix, exemple : Pneu 10 à 19 pouces : 25 €",
  }),
});

export type SettingsData = z.infer<typeof settingsSchema>;

/** « 89,90 » → 8990 */
export function parseEuros(value: string): number | null {
  const clean = value.replace(/[\s€\u00a0\u202f]/g, "").replace(",", ".");
  return /^\d{1,6}(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}

const euros = z.string().transform((value, ctx) => {
  const cents = parseEuros(value);
  if (cents) return cents;
  ctx.addIssue({ code: "custom", message: "Prix invalide, exemple : 89,90" });
  return z.NEVER;
});

const optionalInt = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= min && v <= max), {
      error: `Entre ${min} et ${max}`,
    });

export const productSchema = z
  .object({
    name: text(120).min(2, "Donnez un nom au produit"),
    brand: text(60),
    reference: text(60).transform((v) => v || null),
    description: text(3000),
    condition: z.enum(["NEUF", "OCCASION"]),
    priceCents: euros,
    beforeCents: z.union([z.literal("").transform(() => null), euros]),
    stock: z.coerce.number("Quantité invalide").int("Nombre entier").min(0).max(9999),
    published: z.boolean(),
    categoryId: z.string().min(1, "Choisissez un rayon"),
    width: optionalInt(100, 400),
    height: optionalInt(20, 95),
    diameter: optionalInt(10, 24),
    loadSpeed: text(12).transform((v) => v.toUpperCase()),
    season: z
      .union([z.literal(""), z.enum(["ETE", "HIVER", "QUATRE_SAISONS"])])
      .transform((v) => v || null),
  })
  .refine((v) => v.beforeCents === null || v.beforeCents > v.priceCents, {
    path: ["beforeCents"],
    message: "L'ancien prix doit être plus haut que le prix",
  });

/** Rendez-vous saisi par l'atelier. La date tapée est à l'heure de Paris. */
export const manualAppointmentSchema = z.object({
  site: siteSchema,
  service: text(80).min(2, "Indiquez le travail à faire"),
  name: contactFields.name,
  phone,
  vehicle: text(80),
  plate: text(12).transform(normalizePlate),
  scheduledAt: z.string().transform((value, ctx) => {
    const date = fromParisInput(value);
    if (date) return date;
    ctx.addIssue({ code: "custom", message: "Indiquez le jour et l'heure" });
    return z.NEVER;
  }),
  durationMin: z.coerce.number().int().min(15).max(600),
  adminNote: text(1000),
});

export const customerSchema = z.object({
  name: contactFields.name,
  phone,
  email: optionalEmail,
  address: text(200),
  company: text(120),
  siren: text(20)
    .transform((v) => v.replace(/\s/g, ""))
    .refine((v) => v === "" || isSiren(v), "Neuf chiffres, vérifiez le numéro"),
  note: text(1000),
});

export type ProductInput = z.infer<typeof productSchema>;

export function formatPhone(e164: string): string {
  return e164.replace(/^\+33/, "0").replace(/(\d{2})(?=\d)/g, "$1 ");
}

export type FieldErrors = Record<string, string>;

/** Premier message par champ, clé « hours.2 » pour les champs imbriqués. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of error.issues) result[issue.path.join(".")] ??= issue.message;
  return result;
}
