import Link from "next/link";
import { HoursList } from "@/components/site/hours-list";
import { OpenNow } from "@/components/site/open-now";
import { telHref } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";
import { workshops } from "@/lib/proluxe-content";
import { SITE_KEYS, SITES, TERMS_PATH, WITHDRAW_PATH } from "@/lib/sites";
import type { SettingsData } from "@/lib/validation";

export function mapsHref(site: Site, settings: SettingsData) {
  const query = `${SITES[site].name}, ${settings.addressLine}, ${settings.city}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** La seule fin de page des trois sites : appeler, venir, et les liens. Rien n'y est dit deux fois. */
export function SiteFooter({ site, settings }: { site: Site; settings: SettingsData }) {
  const { nav, call, booking, bookingLabel, name, neighbour } = SITES[site];
  const places =
    site === "PROLUXE"
      ? workshops(settings)
      : [{ city: site === "PIECES" ? "Le magasin" : "L'atelier", address: [settings.addressLine, settings.city], phones: [], map: mapsHref(site, settings) }];

  return (
    <footer className="site-end on-dark">
      <div className="wrap">
        <div className="end-top">
          <div>
            <p className="title title-lg">{call}</p>
            <a href={telHref(settings.phone)} className="title end-phone">
              {settings.phone}
            </a>
          </div>

          <div className="end-grid">
            {places.map(({ city, address, phones, map }) => (
              <div key={city}>
                <h2 className="title title-md">{city}</h2>
                <address className="mt-2 not-italic">
                  {address.map((line) => (
                    <span key={line} className="block sm:whitespace-nowrap">
                      {line}
                    </span>
                  ))}
                </address>
                {phones
                  .filter((phone) => phone !== settings.phone)
                  .map((phone) => (
                    <a key={phone} href={telHref(phone)} className="block w-max py-1 font-bold tabular-nums hover:underline">
                      {phone}
                    </a>
                  ))}
                <a href={map} target="_blank" rel="noreferrer" className="link mt-1 inline-block py-1">
                  Voir l&apos;itinéraire
                </a>
              </div>
            ))}
            <div>
              <OpenNow hours={settings.hours} />
              <div className="mt-2">
                <HoursList hours={settings.hours} />
              </div>
              <Link href={booking} className="link mt-1 inline-block py-1">
                {bookingLabel}
              </Link>
            </div>
          </div>
        </div>

        <p className="end-neighbour">
          {neighbour}{" "}
          {SITE_KEYS.filter((key) => key !== site).map((key) => (
            <Link key={key} href={SITES[key].home} className="link mr-6 inline-block whitespace-nowrap py-1">
              {SITES[key].name}
            </Link>
          ))}
        </p>

        <nav aria-label="Pied de page" className="end-links">
          <span>{name}</span>
          {nav.map(({ href, label }) => (
            <Link key={href} href={href}>
              {label}
            </Link>
          ))}
          <a href={`mailto:${settings.email}`}>{settings.email}</a>
          <Link href="/mentions-legales">Mentions légales</Link>
          <Link href="/confidentialite">Confidentialité</Link>
          {site === "CENTRALE" && (
            <>
              <Link href={TERMS_PATH}>Conditions de vente</Link>
              <Link href={WITHDRAW_PATH}>Renoncer au contrat ici</Link>
            </>
          )}
          {/* Un vrai chargement de page : les droits de l'appareil photo se donnent à l'ouverture de l'espace garage. */}
          <a href="/connexion" rel="nofollow">
            Espace garage
          </a>
        </nav>
      </div>
    </footer>
  );
}
