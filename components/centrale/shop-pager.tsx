import Link from "next/link";

/** `hrefOf` garde la recherche en cours d'une page à l'autre. */
export function ShopPager({ page, pages, hrefOf }: { page: number; pages: number; hrefOf: (page: number) => string }) {
  if (pages < 2) return null;
  return (
    <nav aria-label="Pages" className="mt-14 flex items-center justify-center gap-6">
      {page > 1 && (
        <Link href={hrefOf(page - 1)} className="btn btn-line">
          Précédent
        </Link>
      )}
      <span className="tabular-nums">
        Page {page} sur {pages}
      </span>
      {page < pages && (
        <Link href={hrefOf(page + 1)} className="btn btn-line">
          Suivant
        </Link>
      )}
    </nav>
  );
}
