import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { DamageCheck } from "@/components/proluxe/damage-check";
import { PageTop } from "@/components/site/page-top";
import { GLASS_SERVICES } from "@/lib/proluxe-content";

export const metadata: Metadata = {
  title: "Pare-brise, vitres, lunette arrière et phares à Mézières-sur-Seine | Proluxe Pare-Brise",
  description:
    "Remplacement de pare-brise, réparation d'impact, vitre latérale, lunette arrière, calibrage des caméras et optiques de phare à Mézières-sur-Seine (78).",
  alternates: { canonical: "/vitrages" },
};

export default function GlassPage() {
  return (
    <>
      <PageTop title="Tous les vitrages, du pare-brise au phare" />
      <section className="bg-sky py-16 lg:py-20">
        <div className="wrap">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="title title-lg">Réparer ou remplacer&nbsp;?</h2>
            <p className="mt-4 text-lg">Touchez la vitre à l&apos;endroit de l&apos;impact.</p>
          </div>
          <DamageCheck />
        </div>
      </section>
      <ul className="wrap divide-y divide-line py-10 lg:py-14">
        {GLASS_SERVICES.map((item) => (
          <li
            key={item.id}
            id={item.id}
            className="grid items-center gap-6 py-8 md:grid-cols-[17rem_1fr_auto] md:gap-10"
          >
            <Image
              src={item.photo}
              alt={item.alt}
              width={544}
              height={362}
              sizes="(min-width: 768px) 17rem, 100vw"
              className="aspect-[3/2] w-full rounded object-cover"
            />
            <div>
              <h2 className="title title-md">
                {item.title}
                {item.time && <span className="text-action">, {item.time}</span>}
              </h2>
              <p className="mt-2 max-w-prose text-dim">{item.text}</p>
            </div>
            <Link
              href={`/rendez-vous?prestation=${encodeURIComponent(item.service)}`}
              className="btn btn-line justify-self-start"
              aria-label={`Prendre rendez-vous, ${item.title}`}
            >
              Prendre rendez-vous
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
