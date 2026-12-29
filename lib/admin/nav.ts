import type { Site } from "@/lib/generated/prisma/enums";

/** `shop` : n'existe que pour La Centrale, qui vend des pièces. */
const LINKS = [
  { href: "/admin", label: "Accueil", icon: "home" },
  { href: "/admin/calendrier", label: "Calendrier", icon: "calendar", count: "appointments" },
  { href: "/admin/commandes", label: "Commandes", icon: "orders", count: "orders", shop: true },
  { href: "/admin/produits", label: "Produits", icon: "products", shop: true },
  { href: "/admin/rangement", label: "Rangement", icon: "storage", shop: true },
  { href: "/admin/factures", label: "Factures", icon: "invoices" },
  { href: "/admin/clients", label: "Clients", icon: "customers" },
  { href: "/admin/fournisseurs", label: "Fournisseurs", icon: "suppliers", shop: true },
  { href: "/admin/reglages", label: "Réglages", icon: "settings" },
] as const;

export type AdminLink = (typeof LINKS)[number];

export const isShopLink = (link: AdminLink) => "shop" in link;
export const adminLinks = (garage: Site | null | undefined) =>
  LINKS.filter((link) => garage !== "PROLUXE" || !isShopLink(link));

/** Sur téléphone, la barre du bas tient quatre écrans ; les suivants passent derrière « Menu ». */
export const ON_PHONE_BAR = 4;
