export const WORKSHOP = [
  {
    service: "Montage de pneus",
    text: "Achetés chez nous ou apportés, vos pneus sont montés, équilibrés et gonflés à la bonne pression.",
    action: "Demander un créneau",
  },
  {
    service: "Pose de roues complètes",
    text: "Vos roues hiver ou été sont déjà montées sur jantes : on les échange et on serre au bon couple.",
    action: "Demander un créneau",
  },
  {
    service: "Recherche de pneu",
    text: "Votre taille n'est pas en boutique ? Donnez-nous la plaque ou la taille, on vous rappelle avec un prix.",
    action: "Demander un prix",
  },
] as const;

export const bookingFor = (service: string) =>
  `/centrale-des-pneus/rendez-vous?prestation=${encodeURIComponent(service)}`;
