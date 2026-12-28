import type { ProductCard } from "@/lib/catalog";

/** Du plus précis au plus large : le nom de la pièce d'abord, son rayon ensuite. */
const VISUALS: [word: RegExp, file: string][] = [
  [/plaquette/, "plaquette"],
  [/alternateur|demarreur/, "alterno"],
  [/turbo/, "turbo"],
  [/bougie/, "bougie"],
  [/batterie/, "batterie"],
  [/phare|optique/, "phare"],
  [/disque|frein/, "disque"],
  [/jante/, "roue-nue"],
  [/pneu/, "pneus"],
  [/moteur/, "alterno"],
];

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Sans photo ajoutée par l'atelier, un visuel du même type de pièce plutôt qu'un cadre vide. */
export function productVisual({ name, category }: Pick<ProductCard, "name"> & { category: Pick<ProductCard["category"], "slug"> }) {
  const match = [plain(name), category.slug].map((text) => VISUALS.find(([word]) => word.test(text))).find(Boolean);
  return match ? `/pieces/${match[1]}.webp` : null;
}
