import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProductCard } from "@/components/centrale/product-card";
import { ShopPager } from "@/components/centrale/shop-pager";
import { PartSearch } from "@/components/pieces/part-search";
import { filtersSchema, getCategories, PAGE_SIZE, searchProducts } from "@/lib/catalog";
import { askFor } from "@/lib/pieces-content";
import { PARTS_PATH, SERVICES } from "@/lib/sites";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata: Metadata = {
  title: "Pièces auto en stock à Mézières-sur-Seine",
  description: "Cherchez une pièce auto par nom, marque ou référence dans le stock de Mézières-sur-Seine.",
  alternates: { canonical: PARTS_PATH },
};

function hrefOf(filters: { q?: string; rayon?: string; page?: number }) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value && value !== 1) query.set(key, String(value));
  return query.size ? `${PARTS_PATH}?${query}` : PARTS_PATH;
}

export default async function PartsPage({ searchParams }: Props) {
  const { q, rayon, page } = filtersSchema.parse(await searchParams);
  const [{ products, total }, aisles] = await Promise.all([searchProducts("PIECES", filtersSchema.parse({ q, rayon, page })), getCategories("PIECES")]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (page > pages) redirect(hrefOf({ q, rayon, page: pages }));

  return (
    <>
      <div className="on-dark bg-hero pb-10 pt-4 text-white">
        <div className="wrap">
          <h1 className="title title-lg">{aisles.find(({ slug }) => slug === rayon)?.name ?? "Pièces en stock"}</h1>
          <div className="mt-6">
            <PartSearch key={`${q} ${rayon}`} q={q} rayon={rayon} />
          </div>
          {aisles.length > 1 && (
            <nav aria-label="Rayons" className="aisles">
              <Link href={hrefOf({ q })} aria-current={rayon ? undefined : "true"}>
                Tout
              </Link>
              {aisles.map(({ slug, name }) => (
                <Link key={slug} href={hrefOf({ q, rayon: slug })} aria-current={slug === rayon ? "true" : undefined}>
                  {name}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </div>
      <div className="wrap pb-24 pt-6 lg:pb-28">
        <p className="text-dim" role="status">
          {total === 0 ? "Aucune pièce" : total === 1 ? "1 pièce" : `${total} pièces`}
          {q && ` pour « ${q} »`}
        </p>
        {products.length > 0 ? (
          <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
            <h2 className="sr-only">Pièces</h2>
            {products.map((product, index) => (
              <ProductCard key={product.id} product={product} priority={index < 4} />
            ))}
          </div>
        ) : (
          <div className="mt-4 max-w-xl pb-16">
            <p className="title title-md">On peut vous la chercher</p>
            <p className="mt-2 text-dim">Elle n&apos;est pas en ligne. Donnez-nous son nom et votre plaque, on vous rappelle avec un prix.</p>
            <Link href={askFor(SERVICES.PIECES[0], q)} className="btn btn-action mt-5">
              Demander cette pièce
            </Link>
          </div>
        )}
        <ShopPager page={page} pages={pages} hrefOf={(next) => hrefOf({ q, rayon, page: next })} />
      </div>
    </>
  );
}
