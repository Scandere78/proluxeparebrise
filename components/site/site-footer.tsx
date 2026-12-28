import Link from "next/link";
import { CallButton } from "@/components/site/call-button";
import { HoursList } from "@/components/site/hours-list";
import { telHref } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES, TERMS_PATH, WITHDRAW_PATH } from "@/lib/sites";
import type { SettingsData } from "@/lib/validation";

export function mapsHref(site: Site, settings: SettingsData) {
  const query = `${SITES[site].name}, ${settings.addressLine}, ${settings.city}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function SiteFooter({ site, settings }: { site: Site; settings: SettingsData }) {
  const other = SITES[site === "PROLUXE" ? "CENTRALE" : "PROLUXE"];
  const { name, nav, call } = SITES[site];
  return (
    <footer className="on-dark bg-deep text-white">
      <div className="call-strip">
        <div className="wrap flex flex-col items-center justify-between gap-5 py-10 text-center md:flex-row md:text-left">
          <p className="title title-lg">{call}</p>
          <CallButton phone={settings.phone} className="btn-white btn-big" />
        </div>
      </div>
      <div className="wrap grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1.2fr_1fr_1fr]">
        <div>
          <p className="title text-2xl">{name}</p>
          <address className="mt-3 not-italic text-white/85">
            {settings.addressLine}
            <br />
            {settings.city}
          </address>
          <a href={mapsHref(site, settings)} target="_blank" rel="noreferrer" className="link mt-3 inline-block">
            Voir l&apos;itinéraire
          </a>
        </div>
        <div className="text-white/85">
          <HoursList hours={settings.hours} />
        </div>
        <div className="grid content-start gap-2">
          <a href={telHref(settings.phone)} className="font-bold tabular-nums hover:underline">
            {settings.phone}
          </a>
          <a href={`mailto:${settings.email}`} className="break-words text-white/85 hover:underline">
            {settings.email}
          </a>
        </div>
        <nav aria-label="Pied de page" className="grid content-start gap-2 text-white/85">
          {nav.map(({ href, label }) => (
            <Link key={href} href={href} className="hover:underline">
              {label}
            </Link>
          ))}
          <Link href={other.home} className="hover:underline">
            {other.name}
          </Link>
        </nav>
      </div>
      <div className="border-t border-white/15">
        <div className="wrap flex flex-wrap gap-x-6 gap-y-2 py-5 text-sm text-white/75">
          <Link href="/mentions-legales" className="hover:underline">
            Mentions légales
          </Link>
          <Link href="/confidentialite" className="hover:underline">
            Confidentialité
          </Link>
          {site === "CENTRALE" && (
            <>
              <Link href={TERMS_PATH} className="hover:underline">
                Conditions de vente
              </Link>
              <Link href={WITHDRAW_PATH} className="hover:underline">
                Renoncer au contrat ici
              </Link>
            </>
          )}
          <Link href="/connexion" prefetch={false} rel="nofollow" className="hover:underline sm:ml-auto">
            Espace garage
          </Link>
        </div>
      </div>
    </footer>
  );
}
