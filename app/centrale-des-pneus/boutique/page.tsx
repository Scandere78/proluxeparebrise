import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProductCard } from "@/components/centrale/product-card";
import { ShopFilters } from "@/components/centrale/shop-filters";
import { filtersSchema, getCategories, getTyreSizes, PAGE_SIZE, searchProducts } from "@/lib/catalog";
import { bookingFor } from "@/lib/centrale-content";
import { SHOP_PATH } from "@/lib/sites";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata: Metadata = {
  title: "Pneus en stock à Mézières-sur-Seine",
  description: "Pneus été, hiver et 4 saisons et jantes, à réserver en ligne et à faire monter à Mézières-sur-Seine.",
  alternates: { canonical: SHOP_PATH },
};

export default async function ShopPage({ searchParams }: Props) {
  const raw = await searchParams;
  const filters = filtersSchema.parse(raw);
  const [{ products, total }, categories, sizes] = await Promise.all([
    searchProducts(filters),
    getCategories(),
    getTyreSizes(),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = categories.find((category) => category.slug === filters.rayon);

  const pageHref = (page: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, page })) {
      if (value !== undefined && !(key === "page" && value === 1)) query.set(key, String(value));
    }
    return `${SHOP_PATH}?${query}`;
  };
  // Une vieille adresse au-delà de la dernière page dirait « rien en stock » à tort.
  if (filters.page > pages) redirect(pageHref(pages));

  return (
    <>
      <div className="on-dark bg-hero pb-10 pt-4 text-white">
        <div className="wrap">
          <h1 className="title title-lg">{current?.name ?? "Toute la boutique"}</h1>
          <div className="mt-6">
            <ShopFilters filters={filters} categories={categories} sizes={sizes} />
          </div>
        </div>
      </div>
      <div className="wrap pb-16 pt-6 lg:pb-20">
        <p className="text-dim" role="status">
          {total === 0 ? "Aucun article" : total === 1 ? "1 article" : `${total} articles`}
        </p>
        {products.length > 0 ? (
          <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
            <h2 className="sr-only">Articles</h2>
            {products.map((product, index) => (
              <ProductCard key={product.id} product={product} priority={index < 4} />
            ))}
          </div>
        ) : (
          <div className="mt-4 max-w-xl pb-16">
            <p className="title title-md">On peut sûrement le commander</p>
            <p className="mt-2 text-dim">
              Rien en stock pour cette recherche. Donnez-nous la taille ou votre plaque, on vous rappelle avec un prix.
            </p>
            <Link
              href={bookingFor("Recherche de pneu")}
              className="btn btn-action mt-5"
            >
              Demander un prix
            </Link>
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Pages" className="mt-14 flex items-center justify-center gap-6">
            {filters.page > 1 && (
              <Link href={pageHref(filters.page - 1)} className="btn btn-line">
                Précédent
              </Link>
            )}
            <span className="tabular-nums">
              Page {filters.page} sur {pages}
            </span>
            {filters.page < pages && (
              <Link href={pageHref(filters.page + 1)} className="btn btn-line">
                Suivant
              </Link>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
