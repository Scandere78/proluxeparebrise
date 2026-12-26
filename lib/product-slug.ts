import "server-only";
import { db } from "@/lib/db";
import { slugify } from "@/lib/format";

export async function freeSlug(name: string) {
  const base = slugify(name) || "article";
  for (let suffix = 1; ; suffix++) {
    const slug = suffix === 1 ? base : `${base}-${suffix}`;
    if (!(await db.product.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
}
