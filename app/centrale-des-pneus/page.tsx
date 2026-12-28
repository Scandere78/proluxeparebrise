import type { Metadata } from "next";
import Link from "next/link";
import { FittingPrice } from "@/components/centrale/fitting-price";
import { MiniCar } from "@/components/centrale/mini-car";
import { ProductCard } from "@/components/centrale/product-card";
import { Seasons } from "@/components/centrale/seasons";
import { TyreFinder } from "@/components/centrale/tyre-finder";
import { TyreReader } from "@/components/centrale/tyre-reader";
import { VisitBlock } from "@/components/site/visit-block";
import { getHomeCatalog } from "@/lib/catalog";
import { bookingFor } from "@/lib/centrale-content";
import { getSettings } from "@/lib/settings";
import { SHOP_PATH } from "@/lib/sites";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: { absolute: "Pneus neufs et montage à Épône (78) | La Centrale des Pneus" },
  description:
    "Pneus été, hiver et 4 saisons à Épône. Choisissez votre taille, réservez en ligne, payez et faites monter à l'atelier.",
  alternates: { canonical: "/centrale-des-pneus" },
};

export default async function CentraleHome() {
  const [settings, { products, sizes }] = await Promise.all([getSettings("CENTRALE"), getHomeCatalog()]);

  return (
    <>
      <section className="on-dark home-hero">
        <h1>
          Vos pneus,
          <br />
          montés à Épône
        </h1>
        <p>Choisissez la taille, on s&apos;occupe du montage.</p>
        {sizes.length > 0 ? (
          <TyreFinder sizes={sizes} />
        ) : (
          <Link href={bookingFor("Recherche de pneu")} className="btn btn-white relative z-10 min-h-14 px-7 text-lg">
            Demander un prix
          </Link>
        )}
        <MiniCar part="pneus" />
      </section>

      <section>
        <h2 className="sr-only">Choisir par saison</h2>
        <Seasons />
      </section>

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

      <section className="on-dark bg-action py-16 text-center text-white lg:py-24">
        <div className="wrap">
          <h2 className="title title-lg">
            Pare-brise à changer&nbsp;?
            <br />
            <span className="text-sun">4 pneus neufs offerts</span>
          </h2>
          <p className="mx-auto mb-8 mt-5 max-w-xl text-lg">
            C&apos;est l&apos;un des cadeaux de Proluxe Pare-Brise, à la même adresse, pour tout remplacement. Conditions à
            l&apos;atelier.
          </p>
          <Link href="/" className="btn btn-white btn-big">
            Passer chez Proluxe
          </Link>
        </div>
      </section>

      <VisitBlock site="CENTRALE" settings={settings} />
    </>
  );
}
