import type { Site } from "@/lib/generated/prisma/enums";

/** Les applis du back-office. `shop` : celles qui n'existent que pour certains sites. L'ordre est celui de la barre du téléphone. */
const LINKS = [
  { href: "/admin", label: "Accueil", icon: "home" },
  { href: "/admin/jour", label: "Atelier", icon: "workshop", shop: ["PROLUXE", "CENTRALE"] },
  { href: "/admin/calendrier", label: "Calendrier", icon: "calendar", count: "appointments" },
  { href: "/admin/rangement/scan", label: "Scanner", icon: "scan", shop: ["CENTRALE", "PIECES"] },
  { href: "/admin/stock", label: "Stock", icon: "stock", shop: ["PIECES"] },
  { href: "/admin/factures", label: "Factures", icon: "invoices" },
  { href: "/admin/produits", label: "Produits", icon: "products", shop: ["CENTRALE", "PIECES"] },
  { href: "/admin/rangement", label: "Rangement", icon: "storage", shop: ["CENTRALE", "PIECES"] },
  { href: "/admin/commandes", label: "Commandes", icon: "orders", count: "orders", shop: ["CENTRALE"] },
  { href: "/admin/clients", label: "Clients", icon: "customers" },
  { href: "/admin/fournisseurs", label: "Fournisseurs", icon: "suppliers", shop: ["CENTRALE", "PIECES"] },
  { href: "/admin/reglages", label: "Réglages", icon: "settings" },
] as const;

export type AdminLink = (typeof LINKS)[number];

const isFor = (link: AdminLink, garage: Site) => !("shop" in link) || (link.shop as readonly Site[]).includes(garage);
export const adminLinks = (garage: Site | null | undefined) => LINKS.filter((link) => !garage || isFor(link, garage));
/** L'appli à laquelle appartient un écran. Une demande de rendez-vous fait partie du calendrier. */
export function appOf(path: string): AdminLink {
  const place = path.startsWith("/admin/rendez-vous") ? "/admin/calendrier" : path;
  const inside = LINKS.filter(({ href }) => place === href || place.startsWith(`${href}/`));
  return inside.reduce((best, link) => (link.href.length > best.href.length ? link : best), LINKS[0]);
}
/** L'écran ouvert n'existe pas pour ce site. */
export const isAway = (path: string, garage: Site) => !isFor(appOf(path), garage);

/** Sur téléphone, la barre du bas tient cinq applis ; l'accueil les montre toutes. */
export const ON_PHONE_BAR = 5;
