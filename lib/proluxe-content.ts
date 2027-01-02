import type { SettingsData } from "@/lib/validation";

/** Le cadeau du flyer, au choix du client. */
export const GIFTS = [
  { big: "200 €", small: "en chèque" },
  { big: "4 pneus", small: "neufs" },
  { big: "Révision", small: "offerte" },
] as const;

const mapOf = (address: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Proluxe Pare-Brise, ${address}`)}`;

/** Mézières suit les réglages du back-office ; Rouen et les mobiles viennent du flyer. */
export const workshops = ({ addressLine, city, phone }: SettingsData) => [
  { city: "Mézières-sur-Seine", address: [addressLine, city], phones: [phone, "06 26 61 72 01"], map: mapOf(`${addressLine}, ${city}`) },
  {
    city: "Rouen",
    address: ["33 rue Charles Muller", "76000 Rouen"],
    phones: ["02 79 91 74 93", "06 12 77 35 72"],
    map: mapOf("33 rue Charles Muller, 76000 Rouen"),
  },
];

export const GLASS_SERVICES = [
  {
    id: "remplacement",
    time: "1 h 30",
    service: "Remplacement de pare-brise",
    title: "Remplacement de pare-brise",
    photo: "/photos/pose-pare-brise.webp",
    alt: "Deux techniciens déposent un pare-brise à la ventouse",
    text: "On dépose l'ancien, on nettoie le cadre, on colle le neuf. Toutes marques, étanchéité garantie à vie.",
  },
  {
    id: "impact",
    time: "30 min",
    service: "Réparation d'impact",
    title: "Réparation d'impact",
    photo: "/photos/impact.webp",
    alt: "Impact en étoile sur un pare-brise",
    text: "On injecte une résine dans l'éclat pour l'empêcher de filer. Vous gardez votre pare-brise d'origine.",
  },
  {
    id: "lunette-arriere",
    time: null,
    service: "Lunette arrière",
    title: "Lunette arrière",
    photo: "/photos/lunette-arriere.webp",
    alt: "Pose d'une lunette arrière à l'atelier avec trois ventouses",
    text: "Ce verre-là ne se répare pas. Quand il casse, on le remplace.",
  },
  {
    id: "vitre-laterale",
    time: null,
    service: "Vitre latérale",
    title: "Vitre latérale",
    photo: "/photos/vitre-laterale.webp",
    alt: "Vitre latérale d'une berline tenue à la main",
    text: "Vitre brisée ou mécanisme bloqué : on s'en occupe à l'atelier.",
  },
  {
    id: "calibrage",
    time: null,
    service: "Calibrage des caméras",
    title: "Calibrage des caméras",
    photo: "/photos/calibrage.webp",
    alt: "Technicien au volant devant une mire de calibrage",
    text: "Le freinage d'urgence et le maintien de voie passent par la caméra du pare-brise. Après un remplacement, on la recale.",
  },
  {
    id: "optique",
    time: null,
    service: "Optique de phare",
    title: "Optique de phare",
    photo: "/photos/optique.webp",
    alt: "Polissage d'une optique de phare",
    text: "Phare terni ou fendu : on le polit ou on le remplace, et vous y voyez mieux la nuit.",
  },
] as const;

export const FAQ = [
  {
    q: "Je ne paie vraiment rien\u00a0?",
    a: "Rien, si votre contrat comprend la garantie bris de glace. Votre assurance nous règle le remplacement du pare-brise et nous prenons la franchise à notre charge. On vérifie votre contrat avec vous avant de commencer.",
  },
  {
    q: "Mon assurance m'envoie dans un garage agréé. Suis-je obligé d'y aller\u00a0?",
    a: "Non. Depuis la loi n° 2014-344 du 17 mars 2014, vous choisissez votre réparateur (article L.211-5-1 du Code des assurances). Dites à votre assureur que le vôtre est déjà choisi.",
  },
  {
    // Annexe à l'article A121-1 du Code des assurances, article 7.
    q: "Est-ce que je vais prendre du malus\u00a0?",
    a: "Non. Un sinistre qui ne touche que la garantie bris de glace n'augmente pas votre malus et ne bloque pas votre bonus. Il faut quand même le déclarer à votre assureur.",
  },
  {
    q: "Quel cadeau avec mon pare-brise\u00a0?",
    a: "Pour tout remplacement de pare-brise, vous choisissez : un chèque de 200 €, quatre pneus neufs ou une révision. Vous repartez avec le jour même. Les conditions vous sont données à l'atelier.",
  },
  {
    q: "Combien de temps vais-je rester sans voiture\u00a0?",
    a: "Comptez 1 h 30 pour un pare-brise et 30 minutes pour un impact. Si vous devez rouler entre-temps, on vous prête une voiture gratuitement. Demandez-la en prenant rendez-vous, pour qu'on vous la garde.",
  },
  {
    q: "Mon impact se répare, ou il faut tout changer\u00a0?",
    a: "Un impact plus petit qu'une pièce de 2 €, loin du bord et hors de votre champ de vision, se répare en général. Sinon, on remplace le pare-brise. Le technicien vous le confirme sur place.",
  },
  {
    q: "Le pare-brise est-il garanti\u00a0?",
    a: "L'étanchéité est garantie à vie. Nos pare-brise répondent à la norme européenne 43R, gravée sur le verre.",
  },
] as const;
