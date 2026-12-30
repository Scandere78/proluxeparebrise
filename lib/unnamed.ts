import type { Prisma } from "@/lib/generated/prisma/client";

/** Une boîte scannée avant qu'on sache ce qu'elle contient. */
export const UNNAMED = "À nommer";
/** Le rayon des pièces scannées, en attendant leur vraie place dans la boutique. */
export const TO_SORT = { slug: "a-classer", name: "À classer" };
/** Le même, pour ce qui se scanne chez les pneus. */
export const TYRES_TO_SORT = { slug: "pneus-a-classer", name: "Pneus à classer" };

/** Il manque un nom, un prix ou un rayon pour la vendre. */
export const TO_COMPLETE = {
  category: { site: "PIECES" },
  OR: [{ name: UNNAMED }, { priceCents: 0 }, { category: { slug: TO_SORT.slug } }],
} satisfies Prisma.ProductWhereInput;

/** Masquée, mais plus rien ne manque : elle peut se vendre. */
export const READY_TO_SELL = {
  published: false,
  priceCents: { gt: 0 },
  stock: { gt: 0 },
  name: { not: UNNAMED },
  category: { site: "PIECES", slug: { not: TO_SORT.slug } },
} satisfies Prisma.ProductWhereInput;
