import type { Site } from "@/lib/generated/prisma/enums";

export const SITES = {
  PROLUXE: {
    bookingLabel: "Prendre rendez-vous",
    name: "Proluxe Pare-Brise",
    legalName: "Proluxe Pare Brise",
    siren: "949 970 891",
    home: "/",
    booking: "/rendez-vous",
    call: "Un impact\u00a0? Appelez avant qu'il ne file",
    neighbour: "Des pneus ou une pièce\u00a0? C'est à Mézières-sur-Seine.",
    logo: { src: "/marques/proluxe.png", width: 440, height: 434 },
    nav: [
      { href: "/vitrages", label: "Vitrages" },
      { href: "/assurance", label: "Assurance" },
      { href: "/rendez-vous", label: "Contact" },
    ],
  },
  CENTRALE: {
    bookingLabel: "Prendre rendez-vous",
    name: "La Centrale des Pneus",
    legalName: "La Centrale des Pneus",
    siren: "108 218 264",
    home: "/centrale-des-pneus",
    booking: "/centrale-des-pneus/rendez-vous",
    call: "Un doute sur la taille\u00a0? Appelez",
    neighbour: "Pare-brise à changer\u00a0? Chez Proluxe, 4 pneus neufs font partie des cadeaux au choix. Conditions à l'atelier.",
    logo: { src: "/marques/centrale-des-pneus.png", width: 440, height: 440 },
    nav: [
      { href: "/centrale-des-pneus/boutique", label: "Boutique" },
      { href: "/centrale-des-pneus/atelier", label: "Atelier" },
      { href: "/centrale-des-pneus/rendez-vous", label: "Contact" },
    ],
  },
  PIECES: {
    bookingLabel: "Demander une pièce",
    name: "La Centrale des Pièces",
    legalName: "La Centrale des Pièces",
    siren: "990 891 517",
    home: "/centrale-des-pieces",
    booking: "/centrale-des-pieces/demande",
    call: "Pas sûr de la référence\u00a0? Appelez",
    neighbour: "Il vous faut aussi un pare-brise ou des pneus\u00a0?",
    // Logo provisoire : celui des pneus, avec « Pièces auto » écrit dessus. Le vrai remplacera ce fichier.
    logo: { src: "/marques/centrale-des-pieces.png", width: 440, height: 440 },
    nav: [
      { href: "/centrale-des-pieces/stock", label: "Pièces en stock" },
      { href: "/centrale-des-pieces/demande", label: "Demander une pièce" },
    ],
  },
} as const satisfies Record<Site, unknown>;

/** Dans l'ordre où ils s'affichent partout. */
export const SITE_KEYS = ["PROLUXE", "CENTRALE", "PIECES"] as const satisfies readonly Site[];

/** Les deux sociétés qui tiennent un stock. */
export type Shop = Exclude<Site, "PROLUXE">;
/** Un nouveau rayon va chez les pièces, sauf s'il parle de roues. */
export const shopOf = (slug: string): Shop => (/pneu|jante|^roues?(-|$)/.test(slug) ? "CENTRALE" : "PIECES");

export const PARTS_PATH = "/centrale-des-pieces/stock";
/** Où se lit la fiche d'un article, selon la boutique de son rayon. */
export const productPath = (site: Site, slug: string) => `${site === "PIECES" ? PARTS_PATH : SHOP_PATH}/${slug}`;
export const SHOP_PATH = "/centrale-des-pneus/boutique";
export const CART_PATH = "/centrale-des-pneus/panier";

/** Prestations proposées au rendez-vous, par atelier. */
export const SERVICES = {
  PROLUXE: [
    "Remplacement de pare-brise",
    "Réparation d'impact",
    "Vitre latérale",
    "Lunette arrière",
    "Calibrage des caméras",
    "Optique de phare",
  ],
  CENTRALE: ["Montage de pneus", "Pose de roues complètes", "Recherche de pneu", "Mécanique", "Carrosserie"],
  PIECES: ["Pièce à trouver", "Pièce en stock à mettre de côté", "Compatibilité à vérifier"],
} as const satisfies Record<Site, readonly string[]>;

/** Durée réservée au planning, en minutes. Une prestation absente demande d'abord un devis : pas d'heure en ligne. */
export const SERVICE_MINUTES: Record<Site, Record<string, number>> = {
  PROLUXE: {
    "Remplacement de pare-brise": 90,
    "Réparation d'impact": 30,
    "Vitre latérale": 60,
    "Lunette arrière": 90,
    "Calibrage des caméras": 60,
    "Optique de phare": 60,
  },
  CENTRALE: { "Montage de pneus": 60, "Pose de roues complètes": 30, "Mécanique": 120 },
  PIECES: {},
};

export const TERMS_PATH = "/centrale-des-pneus/conditions-de-vente";
export const WITHDRAW_PATH = "/centrale-des-pneus/retractation";
export const orderPath = (token: string) => `/centrale-des-pneus/commande/${token}`;
export const trackingPath = (site: Site, token: string) => `${site === "PROLUXE" ? "" : SITES[site].home}/suivi/${token}`;
