import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTop } from "@/components/site/page-top";
import { FAQ } from "@/lib/proluxe-content";

export const metadata: Metadata = {
  title: "Bris de glace et assurance : vous choisissez le garage | Proluxe Pare-Brise",
  description:
    "Déclaration, prise en charge, franchise offerte : comment faire remplacer votre pare-brise à Mézières-sur-Seine ou Rouen avec votre assurance, sans avancer les frais.",
  alternates: { canonical: "/assurance" },
};

export default function InsurancePage() {
  return (
    <>
      <PageTop title="Votre assurance paie, vous choisissez le garage">
        <p>
          Votre assureur peut vous conseiller un garage agréé, il ne peut pas vous l&apos;imposer. C&apos;est la loi
          n°&nbsp;2014-344 du 17 mars 2014, article L.211-5-1 du Code des assurances.
        </p>
      </PageTop>

      <section className="grid text-lg lg:grid-cols-[1.2fr_1fr]">
        <div className="px-5 py-16 sm:px-8 lg:py-24 lg:pl-[max(2rem,calc((100vw-77.5rem)/2+2rem))] lg:pr-16">
          <h2 className="title title-lg">Du coup de fil au pare-brise neuf</h2>
          <div className="mt-6 space-y-5 text-pretty">
            <p>
              <strong>Vous nous appelez avec votre contrat sous la main.</strong> On vérifie ensemble la garantie bris de
              glace et on vous propose un créneau, en général sous 24 heures.
            </p>
            <p>
              <strong>Vous déclarez le bris de glace</strong> à votre assureur, par téléphone ou dans son application.
              S&apos;il vous propose un autre garage, répondez que le vôtre est déjà choisi.
            </p>
            <p>
              <strong>On remplace le vitrage en 1 h 30.</strong> Un véhicule de prêt vous attend si vous l&apos;avez
              demandé. Votre assurance nous règle directement et la franchise est à notre charge.
            </p>
          </div>
          <Link href="/rendez-vous" className="btn btn-action mt-8">
            Prendre rendez-vous
          </Link>
        </div>
        <div className="flex flex-col justify-center bg-brand px-5 text-white py-16 sm:px-8 lg:px-16">
          <h2 className="font-bold">À dire à votre assureur</h2>
          <p className="title title-lg mt-4">
            «&nbsp;J&apos;ai un bris de glace et j&apos;ai choisi mon réparateur, c&apos;est Proluxe{" "}
            <span className="whitespace-nowrap">Pare-Brise</span>.&nbsp;»
          </p>
          <p className="mt-10 font-bold">À garder sous la main</p>
          <p className="mt-1">Votre numéro de contrat, votre plaque et la date du bris.</p>
        </div>
      </section>

      <section className="bg-mist py-16 lg:py-20">
        <div className="wrap max-w-3xl">
          <h2 className="title title-lg">Les questions qu&apos;on nous pose</h2>
          <div className="mt-8 grid gap-2">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="question group">
                <summary>
                  {q}
                  <ChevronDown
                    aria-hidden
                    className="size-6 shrink-0 text-action transition-transform group-open:rotate-180"
                  />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
