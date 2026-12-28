import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Gifts } from "@/components/proluxe/gifts";
import { Workshops } from "@/components/proluxe/workshops";
import { CallButton } from "@/components/site/call-button";
import { GoogleRating } from "@/components/site/google-rating";
import { FAQ, GLASS_SERVICES } from "@/lib/proluxe-content";
import { getSettings } from "@/lib/settings";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Pare-brise à Épône (78) et Rouen (76) | Proluxe Pare-Brise",
  description:
    "Impact, fissure ou vitre cassée : Proluxe Pare-Brise répare et remplace tous les vitrages auto à Épône et à Rouen. Franchise offerte, pose en 1 h 30, véhicule de prêt.",
  alternates: { canonical: "/" },
};

const PROMISES = ["Toutes assurances", "Franchise offerte", "Voiture de prêt gratuite", "Rendez-vous sous 24 h"];

export default async function ProluxeHome() {
  const settings = await getSettings("PROLUXE");
  const [replacement, impact, ...others] = GLASS_SERVICES;

  return (
    <>
      <section className="on-dark photo-hero">
        <Image
          data-hero
          src="/photos/lunette-arriere.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div className="photo-hero-text">
          <h1>
            Pare-brise fissuré&nbsp;?
            <br />
            <em>Changé en 1&nbsp;h&nbsp;30</em>
          </h1>
          <p>À Épône et à Rouen, toutes marques. On s&apos;occupe de votre assurance.</p>
          <div className="photo-hero-actions">
            <CallButton phone={settings.phone} className="btn-action btn-big" />
            <Link href="/rendez-vous" className="btn btn-white btn-big">
              Prendre rendez-vous
            </Link>
          </div>
          <GoogleRating settings={settings} />
          {settings.offerTitle && <p className="offer-tag">{settings.offerTitle}</p>}
        </div>
      </section>

      <ul className="promises on-dark">
        {PROMISES.map((promise) => (
          <li key={promise}>{promise}</li>
        ))}
      </ul>

      {settings.offerTitle && <Gifts />}

      <section className="py-16 lg:py-24">
        <div className="wrap">
          <h2 className="title title-lg text-center">
            On répare <em>tout le vitrage auto</em>
          </h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-14 lg:gap-6">
            {[impact, replacement].map((item) => (
              <Link key={item.id} href={`/vitrages#${item.id}`} className="glass-card aspect-[4/3] sm:aspect-[16/11]">
                <Image src={item.photo} alt={item.alt} fill sizes="(min-width: 640px) 50vw, 100vw" />
                <h3 className="title">
                  {item.title}
                  <span>{item.time}</span>
                </h3>
              </Link>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 lg:mt-6 lg:grid-cols-4 lg:gap-6">
            {others.map((item) => (
              <Link key={item.id} href={`/vitrages#${item.id}`} className="glass-card glass-card-small aspect-[4/3]">
                <Image src={item.photo} alt={item.alt} fill sizes="(min-width: 1024px) 25vw, 50vw" />
                <h3 className="title">{item.title}</h3>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="law on-dark">
        <div className="law-text">
          <h2 className="title title-lg">
            Ne laissez personne
            <br />
            <em>choisir à votre place</em>
          </h2>
          <p>
            Vous choisissez votre réparateur, pas votre assurance. C&apos;est la loi n°&nbsp;2014-344 du 17 mars 2014,
            article L.211-5-1 du Code des assurances.
          </p>
          <Link href="/assurance" className="link">
            Comment ça se passe avec l&apos;assurance
          </Link>
        </div>
        <div className="law-call">
          <p className="title title-md">Appelez-nous d&apos;abord</p>
          <p>On s&apos;occupe des démarches.</p>
          <CallButton phone={settings.phone} className="btn-white btn-big" />
        </div>
      </section>

      <section className="py-16 lg:py-24">
        <div className="wrap grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <div className="text-center">
            <p className="title big-price">0&nbsp;€</p>
            <h2 className="title title-lg">à payer chez nous</h2>
            <p className="mx-auto mt-4 max-w-md text-lg text-dim">
              Avec la garantie bris de glace, votre assurance nous règle directement. La franchise, on vous l&apos;offre.
            </p>
          </div>
          <dl className="gains">
            <div>
              <dt>Pose</dt>
              <dd>1&nbsp;h&nbsp;30</dd>
            </div>
            <div>
              <dt>Rendez-vous</dt>
              <dd>Sous 24&nbsp;h</dd>
            </div>
            <div>
              <dt>Voiture de prêt</dt>
              <dd>Gratuite</dd>
            </div>
            <div>
              <dt>Étanchéité</dt>
              <dd>Garantie à vie</dd>
            </div>
            <div>
              <dt>Pare-brise</dt>
              <dd>Norme 43R</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="bg-mist py-16 lg:py-24">
        <div className="wrap max-w-4xl">
          <h2 className="title title-lg text-center">Vos questions</h2>
          <div className="mt-10 grid gap-2">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="question group">
                <summary>
                  {q}
                  <ChevronDown aria-hidden className="size-6 shrink-0 text-action transition-transform group-open:rotate-180" />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <Workshops settings={settings} />
    </>
  );
}
