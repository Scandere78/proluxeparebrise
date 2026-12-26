import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { RateList } from "@/components/site/rate-list";
import { PageTop } from "@/components/site/page-top";
import { bookingFor, WORKSHOP } from "@/lib/centrale-content";
import { getSettings } from "@/lib/settings";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Montage de pneus, mécanique et carrosserie",
  description:
    "Montage et équilibrage de pneus, mécanique, carrosserie et recherche de pièces détachées neuves ou d'occasion à Épône.",
  alternates: { canonical: "/centrale-des-pneus/atelier" },
};

export default async function WorkshopPage() {
  const settings = await getSettings("CENTRALE");

  return (
    <>
      <PageTop title="Pneus, mécanique et carrosserie au même endroit" />
      <div className="relative h-72 sm:h-96 lg:h-[30rem]">
        <Image
          src="/photos/optique.webp"
          alt="Polissage d\'un phare à l\'atelier"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
      </div>
      <div className="wrap pb-16 lg:pb-20">
        <ul className="mt-6 grid sm:grid-cols-2 sm:gap-x-16">
          {WORKSHOP.map(({ service, text, action }) => (
            <li key={service} className="border-b border-line py-9">
              <h2 className="title title-md">{service}</h2>
              <p className="mt-2 max-w-prose text-dim">{text}</p>
              <Link href={bookingFor(service)} className="link mt-3 inline-block py-1">
                {action}
                <span className="sr-only">, {service}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {settings.rates && (
        <section className="bg-mist py-20 lg:py-24">
          <div className="wrap grid gap-10 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
            <div>
              <h2 className="title title-lg">Prix du montage</h2>
              <p className="mt-4 max-w-md text-lg">
                Valve et équilibrage compris. Vous réglez à l&apos;atelier, en carte, en espèces ou en chèque.
              </p>
            </div>
            <RateList rates={settings.rates} />
          </div>
        </section>
      )}
    </>
  );
}
