import { isProductBarcode, readCode, spotNumber } from "@/lib/barcode";
import { z } from "zod";
import { fromParisInput } from "@/lib/paris-time";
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

/** Le nom repart dans nos mails : une adresse web n'a rien à y faire. */
const LINK = /:\/\/|www\.|[@/<>]|\.(com|fr|net|org|ru|io|xyz|info|biz|link|top|shop|me|co)\b/i;
const personName = (missing: string) => text(80).min(2, missing).refine((value) => !LINK.test(value), "Seulement votre nom");

const contactFields = {
  name: personName("Indiquez votre nom"),
  phone,
  email: optionalEmail,
  message: text(1000),
};

export const siteSchema = z.enum(["PROLUXE", "CENTRALE", "PIECES"]);
/** Les garages qui ont des armoires. */
export const shopSchema = siteSchema.exclude(["PROLUXE"]);

export const appointmentSchema = z
  .object({
    ...contactFields,
    site: siteSchema,
    service: z.string(),
    plate: text(12).transform(normalizePlate),
    insurer: text(60),
    /// « 2027-01-12T10:30 », ou vide pour être rappelé.
    slot: z.union([z.literal(""), z.string().regex(/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choisissez une heure")]),
    loanWanted: z.boolean(),
    byWriting: z.boolean(),
  })
  .refine((v) => (SERVICES[v.site] as readonly string[]).includes(v.service), {
    path: ["service"],
    message: "Choisissez une prestation",
  })
  .refine((v) => v.site !== "PIECES" || v.message.length > 1, { path: ["message"], message: "Dites-nous quelle pièce chercher" })
  .refine((v) => !v.byWriting || v.email !== "", { path: ["email"], message: "Il nous faut votre e-mail pour vous écrire" });

export const orderSchema = z.object({
  ...contactFields,
  withFitting: z.boolean(),
  payNow: z.boolean(),
  terms: z.boolean(),
  items: z
    .array(z.object({ id: z.string().min(1).max(40), quantity: z.number().int().min(1).max(20) }))
    .min(1, "Votre sélection est vide")
    .max(30),
})
  // Un achat en ligne laisse une trace écrite : confirmation, conditions, droit de renoncer.
  .refine((v) => !v.payNow || v.email !== "", { path: ["email"], message: "Il nous faut votre e-mail pour la confirmation" })
  .refine((v) => !v.payNow || v.terms, { path: ["terms"], message: "Acceptez les conditions de vente pour payer" });

export const withdrawalSchema = z.object({
  name: personName("Indiquez votre nom et votre prénom"),
  number: z.coerce.number("Numéro à chiffres, il est dans votre mail").int().min(1, "Numéro à chiffres, il est dans votre mail").max(2_147_483_647),
  email: z.email("Adresse e-mail incomplète").max(160),
  message: text(1000),
});

export const cartIdsSchema = z.array(z.string().min(1).max(40)).max(30);

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure au format 09:30");

export const hoursSchema = z
  .array(
    z
      .object({ open: time, close: time, pause: z.object({ from: time, to: time }).optional() })
      .refine((v) => v.open < v.close, "La fermeture doit suivre l'ouverture")
      .refine((v) => !v.pause || (v.open < v.pause.from && v.pause.from < v.pause.to && v.pause.to < v.close), "La pause doit tenir dans la journée")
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

/** « Batteries : », sans prix derrière, range les lignes qui suivent sous un titre. */
const RATE_TITLE = /^\s*(\S[^:]*?)\s*:\s*$/;

/** Les lignes écrites avant le premier titre n'entrent dans aucun groupe. */
export function rateGroups(rates: string) {
  const groups: { title: string; lines: ReturnType<typeof parseRates> }[] = [];
  for (const line of rates.split("\n")) {
    const title = RATE_TITLE.exec(line)?.[1];
    if (title) groups.push({ title, lines: [] });
    else groups.at(-1)?.lines.push(...parseRates(line));
  }
  return groups.filter(({ lines }) => lines.length);
}

export const settingsSchema = z.object({
  phone: phone.transform(formatPhone),
  email: z.email("Adresse e-mail incomplète").max(160),
  addressLine: text(120).min(3, "Indiquez l'adresse"),
  city: text(80).min(3, "Indiquez la ville"),
  hours: hoursSchema,
  bays: z.coerce.number("Nombre entier").int("Nombre entier").min(1, "Au moins une").max(20),
  closedDays: z.array(z.iso.date("Date illisible, exemple : 15/08/2027")).max(60),
  openHolidays: z.boolean(),
  mediator: text(300),
  mediatorUrl: z.union([z.literal(""), z.url({ protocol: /^https$/, error: "Lien complet en https://" }).max(300)]),
  offerTitle: text(60),
  offerText: text(160),
  notice: text(140),
  googleUrl: z.union([
    z.literal(""),
    z.url({ protocol: /^https$/, error: "Lien complet en https://" }).max(500),
  ]),
  googleRating: z.union([z.literal(""), z.string().regex(/^[1-5](,\d)?$/, "Exemple : 4,9")]),
  googleCount: z.coerce.number().int().min(0).max(100_000),
  rates: text(3000).refine((value) => value.split("\n").every((line) => !line.trim() || RATE.test(line) || RATE_TITLE.test(line)), {
    error: "Une ligne par prix, exemple : Pneu 10 à 19 pouces : 25 €",
  }),
});

export type SettingsData = z.infer<typeof settingsSchema>;

/** « 89,90 » → 8990 */
export function parseEuros(value: string): number | null {
  const clean = value.replace(/[\s€\u00a0\u202f]/g, "").replace(",", ".");
  return /^\d{1,6}(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}

/** `empty` : ce que vaut un champ laissé vide. */
const euros = <T>(empty: T) =>
  z.string().transform((value, ctx): number | T => {
    if (!value.trim()) return empty;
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

/** Absent d'une saisie, il ne change pas ; vide, il s'efface. */
const barcode = z
  .string()
  .transform((value) => readCode(value) || null)
  .refine((code) => code === null || isProductBarcode(code), "8 ou 13 chiffres, recopiez ceux sous les barres")
  .refine((code) => code === null || spotNumber(code) === null, "C'est l'étiquette d'une étagère, pas celle d'une pièce")
  .optional();

export const productSchema = z
  .object({
    name: text(120).min(2, "Donnez un nom au produit"),
    brand: text(60),
    reference: text(60).transform((v) => v || null),
    barcode,
    description: text(3000),
    condition: z.enum(["NEUF", "OCCASION"]),
    priceCents: euros(0),
    beforeCents: euros(null),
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
    labelFuel: z.enum(["", "A", "B", "C", "D", "E"]),
    labelWet: z.enum(["", "A", "B", "C", "D", "E"]),
    labelNoise: z.enum(["", "A", "B", "C"]),
    labelNoiseDb: optionalInt(50, 90),
    labelSnow: z.boolean(),
    eprelId: text(12).refine((v) => /^\d*$/.test(v), "Des chiffres seulement"),
  })
  .refine((v) => !v.published || v.priceCents > 0, { path: ["priceCents"], message: "Il faut un prix pour vendre, exemple : 89,90" })
  .refine((v) => v.beforeCents === null || v.beforeCents > v.priceCents, {
    path: ["beforeCents"],
    message: "L'ancien prix doit être plus haut que le prix",
  });

/** Rendez-vous saisi par l'atelier. La date tapée est à l'heure de Paris. */
export const manualAppointmentSchema = z.object({
  site: siteSchema,
  service: text(80).min(2, "Indiquez le travail à faire"),
  name: text(80).min(2, "Indiquez le nom du client"),
  phone,
  email: optionalEmail,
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

/** Secret d'un lien de suivi. */
export const tokenSchema = z.uuid();
