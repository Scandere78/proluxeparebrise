import type { Metadata } from "next";
import Link from "next/link";
import { readSeller } from "@/lib/seller";
import { getSettings } from "@/lib/settings";
import { SITES, TERMS_PATH } from "@/lib/sites";

export const revalidate = 3600;
export const metadata: Metadata = { title: "Mentions légales", alternates: { canonical: "/mentions-legales" } };

export default async function LegalPage() {
  const garages = await Promise.all(
    (["PROLUXE", "CENTRALE"] as const).map(async (site) => ({ site, settings: await getSettings(site), seller: await readSeller(site) })),
  );
  return (
    <article className="wrap max-w-3xl space-y-10 py-14 lg:py-20">
      <h1 className="title title-lg">Mentions légales</h1>
      {garages.map(({ site, settings, seller }) => (
        <section key={site} className="space-y-2">
          <h2 className="title title-md">{SITES[site].name}</h2>
          {seller.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>
            Atelier : {settings.addressLine}, {settings.city}
          </p>
          <p>
            {settings.phone}, {settings.email}
          </p>
          {settings.mediator && (
            <p>
              Médiateur de la consommation : {settings.mediator}
              {settings.mediatorUrl && `, ${settings.mediatorUrl}`}
            </p>
          )}
        </section>
      ))}
      <section className="space-y-2">
        <h2 className="title title-md">Hébergement</h2>
        <p>Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis, vercel.com</p>
      </section>
      <section className="space-y-2">
        <h2 className="title title-md">Réservation et paiement</h2>
        <p>
          Le site permet de demander un rendez-vous et de réserver des articles à régler à l&apos;atelier. Quand le paiement
          par carte est proposé, il passe par Stripe, et les{" "}
          <Link href={TERMS_PATH} className="link">
            conditions de vente
          </Link>{" "}
          s&apos;appliquent.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="title title-md">Contenus</h2>
        <p>
          Les textes, logos et photos appartiennent aux garages ou à leurs partenaires et ne se réutilisent pas sans accord.
          Certains visuels d&apos;articles sont des illustrations, signalées comme telles sur leur fiche.
        </p>
        <p>
          Photos détourées : Pexels, et Wikimedia Commons par A. Chandel et T. Monto (CC BY 4.0), R. Kamenz, UAB Partecha,
          Knaaken et Slcreza (CC BY-SA 4.0).
        </p>
      </section>
    </article>
  );
}
