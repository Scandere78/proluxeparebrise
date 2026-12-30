import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCart } from "@/components/centrale/add-to-cart";
import { ProductCard } from "@/components/centrale/product-card";
import { ProductGallery } from "@/components/centrale/product-gallery";
import { TyreLabel } from "@/components/centrale/tyre-label";
import { JsonLd } from "@/components/site/json-ld";
import { filtersSchema, getProduct, searchProducts } from "@/lib/catalog";
import { bookingFor } from "@/lib/centrale-content";
import { fittingCents } from "@/lib/fitting";
import { formatEuros, SEASON_LABEL, tyreSize } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { SITE_URL } from "@/lib/site-url";
import { SHOP_PATH, SITES } from "@/lib/sites";
import { isPaymentReady } from "@/lib/stripe";

export const revalidate = 3600;

/** Rien au build : chaque fiche se génère à la première visite, puis reste en cache. */
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct("CENTRALE", (await params).slug);
  if (!product) return { title: "Article introuvable" };
  const title = [product.brand, product.name].filter(Boolean).join(" ");
  return {
    title,
    description: `${title} à ${formatEuros(product.priceCents)}, à réserver en ligne et à retirer à Mézières-sur-Seine.`,
    alternates: { canonical: `${SHOP_PATH}/${product.slug}` },
    openGraph: product.images[0] ? { images: [`/media/${product.images[0].id}`] } : undefined,
  };
}

export default async function ProductPage({ params }: Props) {
  const product = await getProduct("CENTRALE", (await params).slug);
  if (!product) notFound();

  const shelf = await searchProducts("CENTRALE", filtersSchema.parse({ rayon: product.category.slug }));
  const mounting = fittingCents((await getSettings("CENTRALE")).rates, product.diameter);
  const similar = shelf.products.filter(({ id }) => id !== product.id).slice(0, 4);

  const specs = [
    ["Taille", tyreSize(product)],
    ["Indices de charge et vitesse", product.loadSpeed],
    ["Saison", product.season && SEASON_LABEL[product.season]],
    ["État", product.condition === "NEUF" ? "Neuf" : "Occasion"],
    ["Référence", product.reference],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  const url = `${SITE_URL}${SHOP_PATH}/${product.slug}`;
  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: [product.brand, product.name, tyreSize(product)].filter(Boolean).join(" "),
    ...(product.brand && { brand: { "@type": "Brand", name: product.brand } }),
    ...(product.reference && { sku: product.reference }),
    ...(product.description && { description: product.description }),
    ...(product.images.length > 0 && { image: product.images.map(({ id }) => `${SITE_URL}/media/${id}`) }),
    offers: {
      "@type": "Offer",
      url,
      price: (product.priceCents / 100).toFixed(2),
      priceCurrency: "EUR",
      availability: `https://schema.org/${product.stock ? "InStock" : "BackOrder"}`,
      itemCondition: `https://schema.org/${product.condition === "NEUF" ? "NewCondition" : "UsedCondition"}`,
      seller: { "@type": "TireShop", name: SITES.CENTRALE.name },
    },
  };

  return (
    <div className="wrap py-8 lg:py-12">
      <JsonLd data={schema} />
      <Link href={`${SHOP_PATH}?rayon=${product.category.slug}`} className="link inline-block py-2">
        {product.category.name}
      </Link>
      <div className="mt-4 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <ProductGallery product={product} />
        <div>
          <h1 className="title title-lg">{[product.brand, product.name].filter(Boolean).join(" ")}</h1>
          <p className="mt-5">
            <span className="price text-5xl">{formatEuros(product.priceCents)}</span>
            {product.beforeCents && (
              <s className="ml-3 text-lg text-dim">
                <span className="sr-only">Ancien prix </span>
                {formatEuros(product.beforeCents)}
              </s>
            )}
          </p>
          <TyreLabel label={product} className="mt-3" />
          {mounting && (
            <p className="mt-3">
              Monté, équilibré chez nous : <b>{formatEuros(product.priceCents + mounting)}</b> par pneu
            </p>
          )}
          <div className="mt-6">
            <AddToCart id={product.id} stock={product.stock} pack={product.width ? 2 : 1} canPay={isPaymentReady()} />
          </div>
          <dl className="mt-8 divide-y divide-line border-y border-line">
            {specs.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-6 py-3">
                <dt className="text-dim">{label}</dt>
                <dd className="text-right font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          {product.description && (
            <p className="mt-6 max-w-prose whitespace-pre-line text-pretty">{product.description}</p>
          )}
          <div className="mt-8 rounded-tile bg-mist p-6">
            <p className="text-lg font-bold">Un doute sur la compatibilité&nbsp;?</p>
            <p className="mt-1 text-dim">Donnez-nous votre plaque, on vérifie avant que vous réserviez.</p>
            <Link href={bookingFor("Recherche de pneu")} className="link mt-3 inline-block py-1">
              Faire vérifier
            </Link>
            {product.diameter && (
              <Link href="/centrale-des-pneus/atelier" className="link ml-6 mt-3 inline-block py-1">
                Prix du montage
              </Link>
            )}
          </div>
        </div>
      </div>
      {similar.length > 0 && (
        <section className="mt-20 border-t border-line pt-14 lg:mt-24">
          <h2 className="title title-lg">Dans le même rayon</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
            {similar.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
