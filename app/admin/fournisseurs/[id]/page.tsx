import Link from "next/link";
import { notFound } from "next/navigation";
import { addSupplierItem, refreshSupplier, removeSupplier } from "@/app/actions/admin-suppliers";
import { AdminForm, AdminInput, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Empty, Pager, SearchBox } from "@/components/admin/list-parts";
import { paging, readListParams } from "@/lib/admin/list";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatEuros } from "@/lib/format";
import { VAT_RATE } from "@/lib/invoice-math";
import { literal } from "@/lib/like";
import type { Prisma } from "@/lib/generated/prisma/client";
import { salePrice } from "@/lib/suppliers/parse";

export const maxDuration = 60;

const MISSING: Record<string, string> = {
  suite: "Le site s'est arrêté avant la fin : seule une partie de son catalogue est ici. Relisez-le plus tard.",
  plafond: "La lecture s'arrête à 2 000 pièces : la suite de son catalogue n'est pas reprise.",
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SupplierPage({ params, searchParams }: Props) {
  await requireAdmin();
  const { id } = await params;
  const query = await searchParams;
  const list = readListParams(query);
  const missing = typeof query.manque === "string" && Object.hasOwn(MISSING, query.manque) ? MISSING[query.manque] : "";
  const supplier = await db.supplier.findUnique({ where: { id } });
  if (!supplier) notFound();
  const words = list.q.split(/\s+/).filter(Boolean).slice(0, 5);
  const where: Prisma.SupplierItemWhereInput = {
    supplierId: id,
    AND: words.map((word) => {
      const contains = { contains: literal(word), mode: "insensitive" as const };
      return { OR: [{ name: contains }, { brand: contains }, { reference: contains }, { category: contains }] };
    }),
  };
  const [items, total] = await Promise.all([
    db.supplierItem.findMany({ where, orderBy: [{ inStock: "desc" }, { name: "asc" }, { id: "asc" }], ...paging(list.page) }),
    db.supplierItem.count({ where }),
  ]);
  const base = `/admin/fournisseurs/${id}`;

  return (
    <>
      <Link href="/admin/fournisseurs" className="link inline-block py-2">
        Fournisseurs
      </Link>
      <h1 className="title title-lg mt-2">{supplier.name}</h1>
      <div className="mt-8">
        <SearchBox base={base} params={list} placeholder="Pièce, marque ou référence" />
      </div>
      <p className="mt-5 text-dim">{total > 1 ? `${total} pièces` : `${total} pièce`}</p>
      {missing && (
        <p role="status" className="mt-2 max-w-prose font-bold">
          {missing}
        </p>
      )}
      {items.some((item) => item.priceIsNet) && (
        <p className="mt-2 text-dim">Ses prix sont hors taxe : le prix conseillé comprend la TVA de {VAT_RATE} %.</p>
      )}

      {items.length ? (
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 py-5">
              <div className="size-16 shrink-0 overflow-hidden rounded bg-mist sm:size-20">
                {item.imageUrl && (
                  // Photo encore chez le fournisseur : elle n'est copiée que si la pièce est choisie.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain" />
                )}
              </div>
              <div className="min-w-0 flex-1 basis-52">
                <p className="font-bold">{item.name}</p>
                <p className="text-sm text-dim">
                  {[item.brand, item.reference, !item.inStock && "épuisé chez lui"].filter(Boolean).join(", ")}
                </p>
                {item.priceCents !== null && (
                  <p className="mt-1 text-sm">
                    Chez lui {formatEuros(item.priceCents)}
                    {item.priceIsNet && " HT"}, conseillé{" "}
                    <strong>{formatEuros(salePrice(item, supplier.marginPercent))}</strong>
                  </p>
                )}
              </div>
              {item.productId ? (
                <Link href={`/admin/produits/${item.productId}`} className="link py-3">
                  Voir ma fiche
                </Link>
              ) : (
                <AdminForm action={addSupplierItem} className="flex flex-wrap items-center gap-3">
                  <input type="hidden" name="id" value={item.id} />
                  <SubmitButton className="btn btn-line">Vendre cette pièce</SubmitButton>
                  <FormStatus />
                </AdminForm>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Aucune pièce pour cette recherche.</Empty>
      )}
      <Pager base={base} params={list} total={total} />

      <section className="mt-16 border-t border-line pt-10">
        <h2 className="title title-md">Mise à jour</h2>
        <p className="mt-2 max-w-prose break-words text-dim">
          Relit le catalogue sur {supplier.url}. Vos fiches déjà en boutique gardent votre prix et votre texte.
        </p>
        <AdminForm action={refreshSupplier} className="mt-6 flex flex-wrap items-end gap-5">
          <input type="hidden" name="id" value={id} />
          <AdminInput label="Votre marge en %" name="margin" inputMode="numeric" defaultValue={supplier.marginPercent} className="w-40" />
          <SubmitButton className="btn btn-line">Relire le catalogue</SubmitButton>
          <FormStatus />
        </AdminForm>
        <div className="mt-6">
          <ConfirmButton
            label="Retirer ce fournisseur"
            title={`Retirer ${supplier.name} ?`}
            text="Son catalogue disparaît du back-office. Vos produits déjà en boutique restent."
            action={removeSupplier.bind(null, id)}
          />
        </div>
      </section>
    </>
  );
}
