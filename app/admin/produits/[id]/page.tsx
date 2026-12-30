import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteProduct } from "@/app/actions/admin";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { PhotoManager } from "@/components/admin/photo-manager";
import { ProductForm } from "@/components/admin/product-form";
import { requireAdmin } from "@/lib/auth";
import { spotCode } from "@/lib/barcode";
import { db } from "@/lib/db";
import { productPath } from "@/lib/sites";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ nouveau?: string }> };

export default async function EditProductPage({ params, searchParams }: Props) {
  await requireAdmin();
  const [{ id }, { nouveau }] = await Promise.all([params, searchParams]);
  const [found, categories] = await Promise.all([
    db.product.findUnique({
      where: { id },
      include: { spot: true, category: { select: { site: true } }, images: { select: { id: true }, orderBy: { position: "asc" } } },
    }),
    db.category.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true, site: true } }),
  ]);
  if (!found) notFound();
  const { images, spot, category, ...product } = found;

  return (
    <>
      <Link href="/admin/produits" className="link inline-block py-2">
        Tous les produits
      </Link>
      <h1 className="title title-lg mt-2">{[product.brand, product.name].filter(Boolean).join(" ")}</h1>
      {nouveau && (
        <p role="status" className="mt-3 text-lg">
          {nouveau === "fournisseur"
            ? "Fiche reprise. Choisissez le rayon, posez votre prix et votre stock, puis mettez-la en boutique."
            : "Produit créé. Ajoutez ses photos ci-dessous."}
        </p>
      )}
      {product.published && (
        <Link href={productPath(category.site, product.slug)} className="mt-2 inline-block py-2 underline">
          Voir dans la boutique
        </Link>
      )}
      <p className="mt-2">
        {spot && <>Rangé sur l&apos;étagère <b>{spotCode(spot)}</b>. </>}
        <Link href={`/admin/rangement?piece=${product.id}`} className="inline-block py-2 underline">
          {spot ? "Voir ou changer sa place" : "Le ranger dans une armoire"}
        </Link>
      </p>
      <div className="mt-10 space-y-14">
        <PhotoManager productId={product.id} images={images} />
        <ProductForm product={product} categories={categories} />
        <ConfirmButton
          label="Supprimer ce produit"
          title="Supprimer ce produit ?"
          text="Sa fiche et ses photos disparaissent pour de bon. Les commandes passées gardent son nom et son prix. Pour le retirer un moment, utilisez plutôt « Retirer de la boutique »."
          action={deleteProduct.bind(null, product.id)}
        />
      </div>
    </>
  );
}
