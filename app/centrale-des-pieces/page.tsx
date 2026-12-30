import type { Metadata } from "next";
import { ChevronDown } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { ProductCard } from "@/components/centrale/product-card";
import { PartSearch } from "@/components/pieces/part-search";
import { BookingForm } from "@/components/site/booking-form";
import { getHomeCatalog } from "@/lib/catalog";
import { SHELF } from "@/lib/pieces-content";
import { getSettings } from "@/lib/settings";
import { PARTS_PATH } from "@/lib/sites";
import { rateGroups } from "@/lib/validation";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: { absolute: "Pièces auto à Mézières-sur-Seine (78) | La Centrale des Pièces" },
  description: "Freinage, batterie, éclairage, moteur : cherchez une pièce auto en stock à Mézières-sur-Seine, ou demandez-la avec votre plaque.",
  alternates: { canonical: "/centrale-des-pieces" },
};

export default async function PiecesHome() {
  const [{ products }, settings] = await Promise.all([getHomeCatalog("PIECES"), getSettings("PIECES")]);
  const prices = rateGroups(settings.rates);

  return (
    <>
      <section className="on-dark home-hero parts-hero">
        <h1>
          La bonne pièce
          <br />
          <em>pour votre voiture</em>
        </h1>
        <p>Cherchez-la en stock, ou envoyez-nous votre plaque : on vérifie qu&apos;elle va sur votre voiture.</p>
        <PartSearch />
        <ul className="shelf">
          {SHELF.map(({ label, q, image, size }, index) => (
            <li key={q} style={{ "--size": size, "--turn": index } as CSSProperties}>
              <Link href={`${PARTS_PATH}?q=${q}`} prefetch={false}>
                <span className="shelf-part">
                  <Image {...image} alt="" priority sizes="(min-width: 1024px) 15vw, 30vw" />
                </span>
                <span className="shelf-label">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {products.length > 0 && (
        <section className="wrap py-20 lg:py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 className="title title-lg">
              En stock
              <br />à Mézières-sur-Seine
            </h2>
            <Link href={PARTS_PATH} className="link">
              Voir tout le stock
            </Link>
          </div>
          <div className="stock-tyres">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {prices.length > 0 && (
        <section className="wrap grid gap-8 py-20 lg:grid-cols-[1fr_1.4fr] lg:gap-20 lg:py-24">
          <div>
            <h2 className="title title-lg">
              Les prix
              <br />
              du comptoir
            </h2>
            <p className="mt-4 max-w-md text-lg">
              «&nbsp;Dès&nbsp;» veut dire que le prix dépend de votre voiture. Donnez-nous la plaque, on vous dit le vôtre.
            </p>
          </div>
          <div className="price-groups">
            {prices.map(({ title, lines }, index) => (
              <details key={title} name="prix" open={index === 0} className="group">
                <summary>
                  {title}
                  <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <dl>
                  {lines.map(({ label, price }) => (
                    <div key={label} className="flex items-baseline justify-between gap-6 py-2.5">
                      <dt>{label}</dt>
                      <dd className="price shrink-0 text-xl">{price}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
          </div>
        </section>
      )}

      <section id="demande" className="bg-sky pb-28 pt-20 lg:pb-36 lg:pt-24">
        <div className="wrap max-w-4xl">
          <h2 className="title title-lg text-center">
            Pas trouvée&nbsp;?
            <br />
            On la cherche
          </h2>
          <p className="mx-auto mb-12 mt-4 max-w-xl text-center text-lg">
            Dites-nous la pièce et votre plaque. On vous rappelle avec un prix, vous décidez ensuite.
          </p>
          <Suspense fallback={<div className="min-h-[36rem]" />}>
            <BookingForm site="PIECES" />
          </Suspense>
        </div>
      </section>
    </>
  );
}
