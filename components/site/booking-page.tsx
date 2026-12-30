import { Suspense, type ReactNode } from "react";
import { BookingForm } from "@/components/site/booking-form";
import { HoursList } from "@/components/site/hours-list";
import { PageTop } from "@/components/site/page-top";
import { mapsHref } from "@/components/site/site-footer";
import { telHref } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";
import { getSettings } from "@/lib/settings";

export async function BookingPage({ site, title, intro, children }: { site: Site; title: string; intro: string; children?: ReactNode }) {
  const settings = await getSettings(site);
  return (
    <>
      <PageTop title={title}>
        <p>{intro}</p>
      </PageTop>
      <div className="wrap grid gap-14 py-14 lg:grid-cols-[1fr_20rem] lg:gap-20 lg:py-20">
        <Suspense fallback={<div className="min-h-[36rem]" />}>
          <BookingForm site={site} />
        </Suspense>
        <aside className="space-y-8 lg:border-l lg:border-line lg:pl-10">
          <div>
            <h2 className="font-bold">Par téléphone</h2>
            <a href={telHref(settings.phone)} className="title title-md mt-1 block hover:text-action">
              {settings.phone}
            </a>
          </div>
          <div>
            <h2 className="font-bold">{site === "PIECES" ? "Au magasin" : "À l'atelier"}</h2>
            <address className="mt-1 not-italic">
              {settings.addressLine}
              <br />
              {settings.city}
            </address>
            <a href={mapsHref(site, settings)} target="_blank" rel="noreferrer" className="link mt-2 inline-block">
              Voir l&apos;itinéraire
            </a>
          </div>
          <HoursList hours={settings.hours} />
          {children}
        </aside>
      </div>
    </>
  );
}
