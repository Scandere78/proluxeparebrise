export const WORKSHOP = [
  {
    service: "Montage de pneus",
    text: "Achetés chez nous ou apportés, vos pneus sont montés, équilibrés et gonflés à la bonne pression.",
    action: "Demander un créneau",
  },
  {
    service: "Mécanique",
    text: "Freins, batterie, entretien : on regarde la voiture avec vous et on annonce le prix avant de commencer.",
    action: "Demander un créneau",
  },
  {
    service: "Carrosserie",
    text: "Rayure, choc ou aile à reprendre : passez avec le véhicule, on chiffre sur place.",
    action: "Demander un créneau",
  },
  {
    service: "Recherche de pièce",
    text: "Pièce neuve ou d'occasion introuvable en boutique ? Donnez-nous la plaque, on la cherche.",
    action: "Demander une pièce",
  },
] as const;

export const bookingFor = (service: string) =>
  `/centrale-des-pneus/rendez-vous?prestation=${encodeURIComponent(service)}`;
