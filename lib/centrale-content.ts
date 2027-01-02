export const WORKSHOP = [
  {
    service: "Montage de pneus",
    text: "Achetés chez nous ou ailleurs, vos pneus repartent montés, équilibrés et gonflés à la bonne pression.",
    action: "Choisir mon horaire",
  },
  {
    service: "Pose de roues complètes",
    text: "Vos pneus hiver ou été sont déjà sur leurs jantes\u00a0? On échange les roues et on serre au bon couple.",
    action: "Choisir mon horaire",
  },
  {
    service: "Recherche de pneu",
    text: "Votre taille n'est pas en boutique\u00a0? Donnez-nous la plaque ou la taille, on vous rappelle avec un prix.",
    action: "Demander un prix",
  },
] as const;

export const bookingFor = (service: string) =>
  `/centrale-des-pneus/rendez-vous?prestation=${encodeURIComponent(service)}`;
