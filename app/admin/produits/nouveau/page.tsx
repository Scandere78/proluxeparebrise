import Link from "next/link";
import { addFromLink } from "@/app/actions/admin-suppliers";
import { AdminForm, AdminInput, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { ProductForm } from "@/components/admin/product-form";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function NewProductPage() {
  await requireAdmin();
  const categories = await db.category.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    select: { id: true, name: true, site: true },
  });
  return (
    <>
      <Link href="/admin/produits" className="link inline-block py-2">
        Tous les produits
      </Link>
      <h1 className="title title-lg mb-8 mt-2">Nouveau produit</h1>
      <section className="mb-14 border-b border-line pb-12">
        <h2 className="title title-md">Depuis le site du fournisseur</h2>
        <p className="mt-2 text-dim">Collez le lien de la pièce : nom, photo et description se remplissent seuls.</p>
        <AdminForm action={addFromLink} className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-start">
          <AdminInput label="Lien de la pièce" name="url" type="url" placeholder="https://" />
          <SubmitButton className="btn btn-line sm:mt-[1.875rem]">Reprendre la fiche</SubmitButton>
          <FormStatus />
        </AdminForm>
      </section>
      <h2 className="title title-md mb-5">À la main</h2>
      <ProductForm categories={categories} />
    </>
  );
}
