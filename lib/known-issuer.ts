import type { Site } from "@/lib/generated/prisma/enums";
import type { IssuerData } from "@/lib/invoice-schemas";
import { vatNumberOf } from "@/lib/siren";

const shared = {
  legalForm: "SASU",
  rcs: "RCS Versailles",
  vatExempt: false,
  headOffice: "ZI des Ardilles, chemin des Ardilles, 78680 Épône",
  insurance: "",
  ape: "4511Z",
  phone: "",
  email: "",
  invoiceNote: "",
  paymentTerms: "Paiement comptant à la remise du véhicule ou des pièces",
};

/**
 * Relevé au registre public le 30/12/2026 (recherche-entreprises.api.gouv.fr), hors capital et RCS.
 * Sert tant que le garage n'a rien enregistré dans ses réglages, et il le confirme à sa première facture.
 */
export const KNOWN_ISSUERS: Record<Site, IssuerData> = {
  PROLUXE: {
    ...shared,
    legalName: "Proluxe Pare Brise",
    capital: "15 000 €",
    siren: "949970891",
    siret: "94997089100014",
    vatNumber: vatNumberOf("949970891"),
  },
  CENTRALE: {
    ...shared,
    legalName: "La Centrale des Pneus",
    capital: "5 000 €",
    siren: "108218264",
    siret: "10821826400019",
    vatNumber: vatNumberOf("108218264"),
  },
  PIECES: {
    ...shared,
    legalName: "La Centrale des Pièces",
    legalForm: "SAS",
    capital: "",
    headOffice: "848 rue Nationale, 78970 Mézières-sur-Seine",
    ape: "4531Z",
    siren: "990891517",
    siret: "99089151700015",
    vatNumber: vatNumberOf("990891517"),
  },
};
