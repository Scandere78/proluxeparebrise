import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Aisles } from "@/components/centrale/aisles";
import { FittingPrice } from "@/components/centrale/fitting-price";
import { MiniCar } from "@/components/centrale/mini-car";
import { PartFinder } from "@/components/centrale/part-finder";
import { ProductCard } from "@/components/centrale/product-card";
import { TyreReader } from "@/components/centrale/tyre-reader";
import { VisitBlock } from "@/components/site/visit-block";
import { getHomeCatalog } from "@/lib/catalog";
import { bookingFor, WORKSHOP } from "@/lib/centrale-content";
import { getSettings } from "@/lib/settings";
import { SHOP_PATH } from "@/lib/sites";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: { absolute: "Pièces auto et pneus à Épône (78) | La Centrale des Pneus" },
  description:
    "Pneus toutes marques, pièces détachées, mécanique et carrosserie à Épône. Réservez en ligne, payez et faites monter à l'atelier.",
  alternates: { canonical: "/centrale-des-pneus" },
};

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export default async function CentraleHome() {
  const [settings, proluxe, { products, sizes, categories }] = await Promise.all([
    getSettings("CENTRALE"),
    getSettings("PROLUXE"),
    getHomeCatalog(),
  ]);

  return (
    <>
      <section className="on-dark home-hero">
        <h1>
          La bonne pièce
          <br />
          pour votre voiture
        </h1>
        <p>Réservez-la ici, on la monte à Épône.</p>
        {categories.length > 0 ? (
          <PartFinder categories={categories} sizes={sizes} />
        ) : (
          <>
            <Link href="/centrale-des-pneus/rendez-vous" className="btn btn-white relative z-10 min-h-14 px-7 text-lg">
              Demander un prix
            </Link>
            <MiniCar />
          </>
        )}
      </section>

      {categories.length > 0 && (
        <section>
          <h2 className="sr-only">Les rayons</h2>
          <Aisles categories={categories} />
        </section>
      )}

      <section className="overflow-hidden bg-sky pt-20 lg:pt-24">
        <div className="wrap">
          <h2 className="title title-lg text-center">Votre taille est écrite sur le pneu</h2>
          <p className="mx-auto mt-4 max-w-xl text-center text-lg">Touchez un chiffre pour savoir ce qu&apos;il dit.</p>
          <TyreReader />
        </div>
      </section>

      {products.length > 0 && (
        <section className="wrap py-20 lg:py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 className="title title-lg">
              En stock à Épône,
              <br />
              monté sur place
            </h2>
            <Link href={SHOP_PATH} className="link">
              Voir la boutique
            </Link>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {settings.rates && (
        <section className="bg-mist py-20 lg:py-28">
          <div className="wrap">
            <h2 className="title title-lg text-center">Combien coûte le montage&nbsp;?</h2>
            <FittingPrice rates={settings.rates} />
            <div className="mt-12 text-center">
              <Link href={bookingFor("Montage de pneus")} className="btn btn-action min-h-14 px-7 text-lg">
                Réserver un montage
              </Link>
            </div>
          </div>
        </section>
      )}

      <section className="grid lg:grid-cols-2">
        <div className="relative min-h-72 sm:min-h-96 lg:order-last">
          <Image
            src="/photos/optique.webp"
            alt="Remise à neuf d'une optique de phare"
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
        <div className="px-5 py-16 sm:px-8 lg:py-24 lg:pl-[max(2rem,calc((100vw-77.5rem)/2+2rem))] lg:pr-16">
          <h2 className="title title-lg">Pas que les pneus</h2>
          {settings.offerTitle && (
            <p className="mt-4 max-w-prose text-lg">
              <strong className="text-action">{settings.offerTitle}</strong> {lowerFirst(settings.offerText)}
            </p>
          )}
          <ul className="mt-8 divide-y divide-line border-y border-line">
            {WORKSHOP.filter(({ service }) => service !== "Montage de pneus").map(({ service, text }) => (
              <li key={service}>
                <Link href={bookingFor(service)} className="group block py-6">
                  <h3 className="title title-md decoration-action decoration-2 underline-offset-4 group-hover:underline">
                    {service}
                  </h3>
                  <p className="mt-2 max-w-prose text-dim">{text}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="on-dark photo-hero photo-band">
        <Image src="/photos/pose-pare-brise.webp" alt="" fill sizes="100vw" className="object-cover" />
        <div className="photo-hero-text">
          <h2 className="title title-lg">
            Pare-brise fissuré&nbsp;?
            <br />
            C&apos;est la porte à côté
          </h2>
          <p className="mb-7 mt-4 max-w-xl text-lg">
            Proluxe Pare-Brise le change en 1&nbsp;h&nbsp;30{proluxe.offerTitle && `, avec ${lowerFirst(proluxe.offerTitle)}`}.
          </p>
          <Link href="/" className="btn btn-white btn-big">
            Passer chez Proluxe
          </Link>
        </div>
      </section>

      <VisitBlock site="CENTRALE" settings={settings} photo="/photos/lunette-arriere.webp" alt="Pose d'une vitre arrière à l'atelier d'Épône" />
    </>
  );
}
