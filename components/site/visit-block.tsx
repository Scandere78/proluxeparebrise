import Image from "next/image";
import Link from "next/link";
import { HoursList } from "@/components/site/hours-list";
import { OpenNow } from "@/components/site/open-now";
import { mapsHref } from "@/components/site/site-footer";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";
import type { SettingsData } from "@/lib/validation";

type Props = { site: Site; settings: SettingsData; photo: string; alt: string };

export function VisitBlock({ site, settings, photo, alt }: Props) {
  return (
    <section className="on-dark grid bg-hero text-white lg:grid-cols-2">
      <div className="relative min-h-72 lg:min-h-[36rem]">
        <Image src={photo} alt={alt} fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
      </div>
      <div className="flex flex-col justify-center gap-6 px-5 py-14 sm:px-8 lg:px-16">
        <h2 className="title title-lg">Passez à l&apos;atelier</h2>
        <address className="text-lg not-italic">
          {settings.addressLine}
          <br />
          {settings.city}
          <span className="mt-2 block">À la sortie de l&apos;A13, entre Mantes-la-Jolie et Les Mureaux.</span>
        </address>
        <div className="space-y-2">
          <OpenNow hours={settings.hours} />
          <HoursList hours={settings.hours} />
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={mapsHref(site, settings)} target="_blank" rel="noreferrer" className="btn btn-white">
            Voir l&apos;itinéraire
          </a>
          <Link href={SITES[site].booking} className="btn border-2 border-white hover:bg-white hover:text-ink">
            Prendre rendez-vous
          </Link>
        </div>
      </div>
    </section>
  );
}
