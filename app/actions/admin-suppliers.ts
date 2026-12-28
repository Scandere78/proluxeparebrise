"use server";

import type { AdminResult } from "@/app/actions/admin";
import { refresh } from "@/lib/admin/refresh";
import { goTo } from "@/lib/admin/go-to";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { createFromSupplier, readProductLink, SEPARATE, syncSupplier } from "@/lib/suppliers";
import { parsePublicUrl, SupplierError } from "@/lib/suppliers/safe-fetch";

const failure = (message: string): AdminResult => ({ ok: false, message });
const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

const askWhich = ({ id, name, brand }: { id: string; name: string; brand: string }): AdminResult => ({
  ...failure(`Vous avez déjà cette référence : ${[brand, name].filter(Boolean).join(" ")}. Est-ce la même pièce ?`),
  choices: [
    { value: id, label: "Oui, ouvrir ma fiche" },
    { value: SEPARATE, label: "Non, fiche à part" },
  ],
});

function readMargin(value: string) {
  const margin = Number(value.replace(",", "."));
  return value !== "" && Number.isInteger(margin) && margin >= 0 && margin <= 500 ? margin : null;
}

export async function connectSupplier(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const margin = readMargin(field(form, "margin"));
  if (margin === null) return { ...failure("Vérifiez la marge."), errors: { margin: "Un nombre entre 0 et 500" } };
  let id: string;
  let missing = "";
  try {
    const url = parsePublicUrl(field(form, "url"));
    const name = field(form, "name").slice(0, 60) || url.hostname.replace(/^www\./, "");
    id = (await db.supplier.create({ data: { name, url: url.href, marginPercent: margin }, select: { id: true } })).id;
    try {
      ({ missing } = await syncSupplier(id));
    } catch (error) {
      await db.supplier.delete({ where: { id } });
      throw error;
    }
  } catch (error) {
    if (error instanceof SupplierError) return { ...failure(error.message), errors: { url: "Site non relié" } };
    throw error;
  }
  refresh();
  return goTo(`/admin/fournisseurs/${id}${missing && `?manque=${missing}`}`);
}

export async function refreshSupplier(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const margin = readMargin(field(form, "margin"));
  if (margin === null) return failure("La marge va de 0 à 500 %.");
  const id = field(form, "id");
  await db.supplier.update({ where: { id }, data: { marginPercent: margin } });
  try {
    const { count, missing } = await syncSupplier(id);
    refresh();
    return { ok: true, message: `${count} pièces à jour${missing ? ". C'est la limite, la suite du catalogue n'est pas reprise." : ""}` };
  } catch (error) {
    refresh();
    if (error instanceof SupplierError) return failure(error.message);
    throw error;
  }
}

export async function removeSupplier(id: string) {
  await requireAdmin();
  await db.supplier.delete({ where: { id } });
  refresh();
  return goTo("/admin/fournisseurs");
}

export async function addSupplierItem(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const item = await db.supplierItem.findUnique({ where: { id: field(form, "id") }, include: { supplier: true } });
  if (!item) return failure("Cette pièce a changé. Rechargez la page.");
  let productId = item.productId;
  if (!productId) {
    const made = await createFromSupplier(item, item.supplier.marginPercent, field(form, "choice"));
    if ("taken" in made) return askWhich(made.taken);
    productId = made.id;
  }
  await db.supplierItem.update({ where: { id: item.id }, data: { productId } });
  refresh();
  return goTo(`/admin/produits/${productId}?nouveau=fournisseur`);
}

export async function addFromLink(form: FormData): Promise<AdminResult> {
  await requireAdmin();
  let productId: string;
  try {
    const made = await createFromSupplier(await readProductLink(field(form, "url")), 0, field(form, "choice"));
    if ("taken" in made) return askWhich(made.taken);
    productId = made.id;
  } catch (error) {
    if (error instanceof SupplierError) return { ...failure(error.message), errors: { url: "Fiche non reprise" } };
    throw error;
  }
  refresh();
  return goTo(`/admin/produits/${productId}?nouveau=fournisseur`);
}
