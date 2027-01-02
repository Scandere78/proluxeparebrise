import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { FittingPrice } from "@/components/centrale/fitting-price";
import { ProductCard } from "@/components/centrale/product-card";
import { Seasons } from "@/components/centrale/seasons";
import { TyreFinder } from "@/components/centrale/tyre-finder";
import { TyreReader } from "@/components/centrale/tyre-reader";
import { getHomeCatalog } from "@/lib/catalog";
import { bookingFor } from "@/lib/centrale-content";
import { fittingCents } from "@/lib/fitting";
import { getSettings } from "@/lib/settings";
import { SHOP_PATH } from "@/lib/sites";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: { absolute: "Pneus neufs et montage à Mézières-sur-Seine (78) | La Centrale des Pneus" },
  description:
    "Pneus à changer ? Prix du montage affiché, valve et équilibrage compris. Achetés chez nous ou ailleurs, on les monte à Mézières-sur-Seine.",
  alternates: { canonical: "/centrale-des-pneus" },
};

export default async function CentraleHome() {
  const [settings, { products, sizes }] = await Promise.all([getSettings("CENTRALE"), getHomeCatalog("CENTRALE")]);
  // 16 pouces : la taille courante, au premier prix de la grille.
  const mounting = fittingCents(settings.rates, 16);

  return (
    <>
      <section className="on-dark home-hero">
        <h1>
          Pneus à changer&nbsp;?
          <br />
          <em>{mounting ? <>Montage dès {(mounting / 100).toLocaleString("fr-FR")}&nbsp;€</> : "On les monte ici"}</em>
        </h1>
        <p>
          {mounting && "Par pneu, valve et équilibrage compris. "}Achetés chez nous ou ailleurs, on les monte
          à&nbsp;Mézières-sur-Seine.
        </p>
        {sizes.length > 0 ? (
          <TyreFinder sizes={sizes} />
        ) : (
          <Link href={bookingFor("Recherche de pneu")} className="btn btn-white relative z-10 min-h-14 px-7 text-lg">
            Avoir le prix de mes pneus
          </Link>
        )}
        <Image
          data-hero
          src="/pieces/roue-nue.webp"
          alt=""
          width={820}
          height={820}
          priority
          sizes="(min-width: 768px) 52rem, 120vw"
          className="big-wheel"
        />
      </section>

      <section>
        <h2 className="sr-only">Choisir par saison</h2>
        <Seasons />
      </section>

      <section className="overflow-hidden bg-sky pt-20 lg:pt-24">
        <div className="wrap">
          <h2 className="title title-lg text-center">Votre taille est écrite sur le pneu</h2>
          <p className="mx-auto mt-4 max-w-xl text-center text-lg">
            Touchez un chiffre pour savoir ce qu&apos;il dit. Encore un doute&nbsp;? Donnez-nous votre plaque, on vérifie.
          </p>
          <TyreReader />
        </div>
      </section>

      {products.length > 0 && (
        <section className="wrap py-20 lg:py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <h2 className="title title-lg">
                En stock à Mézières,
                <br />
                monté sur place
              </h2>
              <p className="mt-4 max-w-md text-lg">Réservez en ligne, vous pouvez payer à l&apos;atelier.</p>
            </div>
            <Link href={SHOP_PATH} className="link">
              Voir la boutique
            </Link>
          </div>
          <div className="stock-tyres">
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
                Choisir mon horaire
              </Link>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
