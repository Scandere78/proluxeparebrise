import type { Site } from "@/lib/generated/prisma/enums";

export const SITES = {
  PROLUXE: {
    name: "Proluxe Pare-Brise",
    legalName: "Proluxe Pare Brise",
    siren: "949 970 891",
    home: "/",
    booking: "/rendez-vous",
    call: "Un impact\u00a0? Réagissez vite",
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
    call: "Un pneu, une\u00a0pièce\u00a0? Appelez",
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
  CENTRALE: ["Montage de pneus", "Carrosserie", "Mécanique", "Recherche de pièce"],
} as const satisfies Record<Site, readonly string[]>;
