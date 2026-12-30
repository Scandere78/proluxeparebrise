"use server";

import { revalidateTag } from "next/cache";
import { z } from "zod";
import type { AdminResult } from "@/app/actions/admin";
import { refresh } from "@/lib/admin/refresh";
import { requireAdmin } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/catalog";
import { countOnShelf, joinCounted, nameCounted, type Counted } from "@/lib/count-parts";
import { db } from "@/lib/db";
import { readPart, type Part } from "@/lib/storage";
import { READY_TO_SELL, UNNAMED } from "@/lib/unnamed";

const idSchema = z.string().min(1).max(40);

const batchSchema = z.object({ id: z.uuid(), quantity: z.number().int().min(1).max(999), day: z.iso.date(), photo: z.boolean().optional() });

export async function countPart(spotId: string, code: string, batch: z.input<typeof batchSchema>): Promise<Counted> {
  await requireAdmin();
  const counted = await countOnShelf(idSchema.parse(spotId), z.string().max(200).parse(code), batchSchema.parse(batch));
  if (counted.kind === "here" && counted.part.published) revalidateTag(CATALOG_TAG);
  return counted;
}

const hintSchema = z.object({ name: z.string().trim().min(2).max(120), brand: z.string().trim().max(60), reference: z.string().trim().max(60) });

export async function namePart(id: string, hint: z.input<typeof hintSchema>): Promise<{ part: Part | null; twin: Part | null }> {
  await requireAdmin();
  const { name, brand, reference } = hint;
  return nameCounted(idSchema.parse(id), hintSchema.parse({ name, brand, reference }));
}

export async function joinPart(id: string, twinId: string): Promise<AdminResult & { part?: Part }> {
  await requireAdmin();
  const pair = [idSchema.parse(id), idSchema.parse(twinId)] as const;
  const joined = await db.$transaction((tx) => joinCounted(tx, ...pair));
  if (joined === null) return { ok: false, message: "Ces deux fiches ne peuvent pas être réunies. Ouvrez-les pour comparer." };
  revalidateTag(CATALOG_TAG);
  refresh();
  return { ok: true, message: "Une seule fiche maintenant", part: (await readPart(twinId)) ?? undefined };
}

/** Un scan de trop. Seule une boîte encore sans nom ni prix s'efface d'ici, et seulement si personne d'autre n'en a compté. */
export async function dropCounted(id: string, seen: number): Promise<AdminResult> {
  await requireAdmin();
  const { count } = await db.product.deleteMany({ where: { id: idSchema.parse(id), name: UNNAMED, stock: z.number().int().parse(seen), published: false, priceCents: 0, orderItems: { none: {} } } });
  return count ? { ok: true, message: "Ligne retirée" } : { ok: false, message: "Cette pièce a changé entre-temps. Ouvrez sa fiche pour la supprimer." };
}

export async function publishReady(ids: string[]): Promise<AdminResult> {
  await requireAdmin();
  const { count } = await db.product.updateMany({ where: { ...READY_TO_SELL, id: { in: z.array(idSchema).max(100).parse(ids) } }, data: { published: true } });
  revalidateTag(CATALOG_TAG);
  refresh();
  return { ok: count > 0, message: count > 1 ? `${count} pièces en ligne` : count ? "1 pièce en ligne" : "Rien à mettre en ligne." };
}
