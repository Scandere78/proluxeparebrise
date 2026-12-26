import { z } from "zod";
import { invoiceLinesSchema } from "@/lib/invoice-math";
import { isSiren } from "@/lib/siren";
import { normalizePlate, siteSchema } from "@/lib/validation";

const text = (max: number) => z.string().trim().max(max, `${max} caractères au maximum`);
const siren = text(20).transform((value) => value.replace(/\s/g, ""));

export const issuerSchema = z
  .object({
    legalName: text(100).min(2, "Indiquez la raison sociale"),
    legalForm: text(60).min(2, "Exemple : SASU, SARL, Entrepreneur individuel"),
    capital: text(30),
    siren: siren.refine(isSiren, "Neuf chiffres, vérifiez le numéro"),
    rcs: text(80),
    vatNumber: text(20).transform((v) => v.replace(/\s/g, "").toUpperCase()),
    vatExempt: z.boolean(),
    headOffice: text(200).min(5, "Indiquez l'adresse du siège"),
    insurance: text(300),
    paymentTerms: text(200).min(3, "Indiquez les conditions de paiement"),
  })
  .refine((v) => v.vatExempt || /^FR[0-9A-Z]{2}\d{9}$/.test(v.vatNumber), {
    path: ["vatNumber"],
    message: "Exemple : FR12345678901",
  });
export type IssuerData = z.infer<typeof issuerSchema>;

export const invoiceSchema = z.object({
  /// Choisi à l'ouverture du formulaire : deux envois du même formulaire font une seule facture.
  id: z.uuid(),
  site: siteSchema,
  customerId: z.string().max(40),
  orderId: z.string().max(40),
  appointmentId: z.string().max(40),
  buyerName: text(120).min(2, "Indiquez le nom du client"),
  buyerAddress: text(200),
  buyerEmail: z.union([z.literal(""), z.email("Adresse e-mail incomplète").max(160)]),
  buyerSiren: siren.refine((v) => v === "" || isSiren(v), "Neuf chiffres, vérifiez le numéro"),
  vehicle: text(80),
  plate: text(12).transform(normalizePlate),
  serviceDate: z.iso.date("Date invalide"),
  lines: invoiceLinesSchema,
});
export type InvoiceInput = z.infer<typeof invoiceSchema>;
