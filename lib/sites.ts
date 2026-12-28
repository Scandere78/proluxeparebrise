import type { Site } from "@/lib/generated/prisma/enums";

export const SITES = {
  PROLUXE: {
    name: "Proluxe Pare-Brise",
    legalName: "Proluxe Pare Brise",
    siren: "949 970 891",
    home: "/",
    booking: "/rendez-vous",
    call: "Un impact\u00a0? Réagissez vite",
    neighbour: "Des pneus à changer\u00a0? On les monte à Mézières-sur-Seine.",
    logo: { src: "/marques/proluxe.png", width: 440, height: 434 },
    nav: [
      { href: "/vitrages", label: "Vitrages" },
      { href: "/assurance", label: "Assurance" },
      { href: "/rendez-vous", label: "Contact" },
    ],
  },
  CENTRALE: {
    name: "La Centrale des Pneus",
    legalName: "La Centrale des Pneus",
    siren: "108 218 264",
    home: "/centrale-des-pneus",
    booking: "/centrale-des-pneus/rendez-vous",
    call: "Besoin de pneus\u00a0? Appelez",
    neighbour: "Pare-brise à changer\u00a0? 4 pneus neufs offerts parmi les cadeaux, conditions à l'atelier.",
    logo: { src: "/marques/centrale-des-pneus.png", width: 440, height: 440 },
    nav: [
      { href: "/centrale-des-pneus/boutique", label: "Boutique" },
      { href: "/centrale-des-pneus/atelier", label: "Atelier" },
      { href: "/centrale-des-pneus/rendez-vous", label: "Contact" },
    ],
  },
} as const satisfies Record<Site, unknown>;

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
};

export const TERMS_PATH = "/centrale-des-pneus/conditions-de-vente";
export const WITHDRAW_PATH = "/centrale-des-pneus/retractation";
export const orderPath = (token: string) => `/centrale-des-pneus/commande/${token}`;
export const trackingPath = (site: Site, token: string) => `${site === "PROLUXE" ? "" : "/centrale-des-pneus"}/suivi/${token}`;
