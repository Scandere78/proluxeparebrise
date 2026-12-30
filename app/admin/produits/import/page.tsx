import Link from "next/link";
import { ImportForm } from "@/components/admin/import-form";
import { requireAdmin } from "@/lib/auth";
import { MAX_ROWS } from "@/lib/product-import";

export default async function ImportPage() {
  await requireAdmin();
  return (
    <>
      <Link href="/admin/produits" className="link inline-block py-2">
        Tous les produits
      </Link>
      <h1 className="title title-lg mt-2">Importer une liste</h1>
      <div className="mb-8 mt-4 max-w-prose space-y-3">
        <p>
          Enregistrez votre liste Excel en CSV. Il lui faut un nom, un rayon et un prix, avec la référence ou le code-barres.{" "}
          {MAX_ROWS} lignes au maximum.
        </p>
        <p>Les boîtes déjà scannées en rayon retrouvent leur nom et leur prix. Vous voyez le résultat avant d&apos;enregistrer.</p>
        {/* Un fichier à télécharger, pas une page : pas de préchargement. */}
        <a href="/admin/export/produits" download className="link inline-block py-2">
          Télécharger le modèle avec vos produits actuels
        </a>
      </div>
      <ImportForm />
    </>
  );
}
