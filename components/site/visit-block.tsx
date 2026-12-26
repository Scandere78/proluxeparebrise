import Link from "next/link";
import { HoursList } from "@/components/site/hours-list";
import { OpenNow } from "@/components/site/open-now";
import { mapsHref } from "@/components/site/site-footer";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";
import type { SettingsData } from "@/lib/validation";

type Props = { site: Site; settings: SettingsData };

export function VisitBlock({ site, settings }: Props) {
  return (
    <section className="on-dark bg-hero py-16 text-white lg:py-24">
      <div className="wrap grid gap-8 lg:grid-cols-2 lg:gap-x-20">
        <div>
          <h2 className="title title-lg">Passez à l&apos;atelier</h2>
          <address className="mt-6 text-lg not-italic">
            {settings.addressLine}
            <br />
            {settings.city}
            <span className="mt-2 block">À la sortie de l&apos;A13, entre Mantes-la-Jolie et Les Mureaux.</span>
          </address>
        </div>
        <div className="space-y-6">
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
      </div>
    </section>
  );
}
