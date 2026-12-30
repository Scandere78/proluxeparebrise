export const ORDER_STATUS = {
  PAIEMENT: "Paiement en cours",
  NOUVELLE: "À préparer",
  PRETE: "Prête",
  RETIREE: "Retirée",
  ANNULEE: "Annulée",
} as const;

export const APPOINTMENT_STATUS = {
  NOUVEAU: "À rappeler",
  CONFIRME: "Confirmé",
  TERMINE: "Terminé",
  ANNULE: "Annulé",
} as const;

export const SITE_LABEL = { PROLUXE: "Proluxe", CENTRALE: "Pneus", PIECES: "Pièces" } as const;
