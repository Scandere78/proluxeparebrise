import Link from "next/link";
import { connectSupplier } from "@/app/actions/admin-suppliers";
import { AdminForm, AdminInput, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";

/** Lire plusieurs pages de catalogue peut prendre près d'une minute. */
export const maxDuration = 60;

export default async function SuppliersPage() {
  await requireAdmin();
  const suppliers = await db.supplier.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { items: true } } },
  });
  return (
    <>
      <div className="page-head">
        <h1 className="title title-lg">Fournisseurs</h1>
      </div>
      <p className="mt-5 max-w-prose">
        Reliez le site où vous achetez vos pièces. Vous choisissez ensuite celles à vendre et votre prix, la fiche est déjà
        écrite.
      </p>

      {suppliers.length > 0 && (
        <ul className="mt-5 divide-y border-y border-line divide-line">
          {suppliers.map((supplier) => (
            <li key={supplier.id}>
              <Link
                href={`/admin/fournisseurs/${supplier.id}`}
                className="row flex-wrap justify-between"
              >
                <span className="text-[1.0625rem] font-semibold">{supplier.name}</span>
                <span className="text-dim">
                  {supplier._count.items} pièces
                  {supplier.syncedAt && `, relu le ${formatDateTime(supplier.syncedAt)}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-10">
        <h2 className="title title-md">Relier un fournisseur</h2>
        <AdminForm action={connectSupplier} className="mt-6 grid gap-6 sm:grid-cols-[1fr_9rem]">
          <AdminInput
            label="Adresse du site ou du fichier CSV"
            name="url"
            type="url"
            inputMode="url"
            placeholder="https://"
            hint="Fonctionne avec les boutiques Shopify, WooCommerce et les catalogues CSV."
          />
          <AdminInput label="Votre marge en %" name="margin" inputMode="numeric" defaultValue="30" />
          <AdminInput label="Nom (facultatif)" name="name" maxLength={60} />
          <div className="flex flex-wrap items-center gap-5 sm:col-span-2">
            <SubmitButton>Relier ce fournisseur</SubmitButton>
            <FormStatus />
          </div>
        </AdminForm>
        <p className="mt-6 max-w-prose text-dim">
          Reprenez seulement les textes et photos d&apos;un fournisseur qui vous y autorise.
        </p>
      </section>
    </>
  );
}
