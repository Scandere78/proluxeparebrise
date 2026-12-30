import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductGallery } from "@/components/centrale/product-gallery";
import { CallButton } from "@/components/site/call-button";
import { JsonLd } from "@/components/site/json-ld";
import { getProduct } from "@/lib/catalog";
import { formatEuros, productLabel } from "@/lib/format";
import { askFor } from "@/lib/pieces-content";
import { getSettings } from "@/lib/settings";
import { SITE_URL } from "@/lib/site-url";
import { PARTS_PATH, SERVICES, SITES } from "@/lib/sites";

export const revalidate = 3600;

/** Rien au build : chaque fiche se génère à la première visite, puis reste en cache. */
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const part = await getProduct("PIECES", (await params).slug);
  if (!part) return { title: "Pièce introuvable" };
  return {
    title: productLabel(part),
    description: `${productLabel(part)} à ${formatEuros(part.priceCents)}, à retirer à Mézières-sur-Seine.`,
    alternates: { canonical: `${PARTS_PATH}/${part.slug}` },
    openGraph: part.images[0] ? { images: [`/media/${part.images[0].id}`] } : undefined,
  };
}

export default async function PartPage({ params }: Props) {
  const [part, { phone }] = await Promise.all([params.then(({ slug }) => getProduct("PIECES", slug)), getSettings("PIECES")]);
  if (!part) notFound();
  const name = productLabel(part);
  const asked = [name, part.reference].filter(Boolean).join(", ");
  const specs = [
    ["Référence", part.reference],
    ["Marque", part.brand],
    ["État", part.condition === "NEUF" ? "Neuf" : "Occasion"],
  ].filter(([, value]) => value);

  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    ...(part.brand && { brand: { "@type": "Brand", name: part.brand } }),
    ...(part.reference && { mpn: part.reference }),
    ...(part.description && { description: part.description }),
    ...(part.images.length > 0 && { image: part.images.map(({ id }) => `${SITE_URL}/media/${id}`) }),
    offers: {
      "@type": "Offer",
      url: `${SITE_URL}${PARTS_PATH}/${part.slug}`,
      price: (part.priceCents / 100).toFixed(2),
      priceCurrency: "EUR",
      availability: `https://schema.org/${part.stock ? "InStoreOnly" : "BackOrder"}`,
      itemCondition: `https://schema.org/${part.condition === "NEUF" ? "NewCondition" : "UsedCondition"}`,
      seller: { "@type": "AutoPartsStore", name: SITES.PIECES.name },
    },
  };

  return (
    <div className="wrap pb-24 pt-8 lg:pb-28 lg:pt-12">
      <JsonLd data={schema} />
      <Link href={`${PARTS_PATH}?rayon=${part.category.slug}`} className="link inline-block py-2">
        {part.category.name}
      </Link>
      <div className="mt-4 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <ProductGallery product={part} />
        <div>
          <h1 className="title title-lg">{name}</h1>
          <p className="mt-5">
            <span className="price text-5xl">{formatEuros(part.priceCents)}</span>
            {part.beforeCents && (
              <s className="ml-3 text-lg text-dim">
                <span className="sr-only">Ancien prix </span>
                {formatEuros(part.beforeCents)}
              </s>
            )}
          </p>
          <p className="mt-2 text-lg">{part.stock ? "En stock, à retirer à Mézières-sur-Seine" : "Sur commande"}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={askFor(part.stock ? SERVICES.PIECES[1] : SERVICES.PIECES[0], asked)} className="btn btn-action btn-big">
              {part.stock ? "Faire mettre de côté" : "Demander cette pièce"}
            </Link>
            <CallButton phone={phone} className="btn-line btn-big" />
          </div>
          <dl className="mt-8 divide-y divide-line border-y border-line">
            {specs.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-6 py-3">
                <dt className="text-dim">{label}</dt>
                <dd className="text-right font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          {part.description && <p className="mt-6 max-w-prose whitespace-pre-line text-pretty">{part.description}</p>}
          <p className="mt-8">
            Pas sûr qu&apos;elle aille sur votre voiture&nbsp;?{" "}
            <Link href={askFor(SERVICES.PIECES[2], asked)} className="link">
              Donnez-nous votre plaque
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
