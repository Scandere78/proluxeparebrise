import { CallBar } from "@/components/site/call-bar";
import { SiteFooter, mapsHref } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import type { Site } from "@/lib/generated/prisma/enums";
import { getSettings } from "@/lib/settings";
import { SITES } from "@/lib/sites";

const SCHEMA_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export async function SiteShell({ site, children }: { site: Site; children: React.ReactNode }) {
  const settings = await getSettings(site);
  const [postalCode, ...city] = settings.city.split(" ");
  const business = {
    "@context": "https://schema.org",
    "@type": site === "PROLUXE" ? "AutoRepair" : "TireShop",
    name: SITES[site].name,
    telephone: settings.phone,
    email: settings.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: settings.addressLine,
      postalCode,
      addressLocality: city.join(" "),
      addressCountry: "FR",
    },
    hasMap: mapsHref(site, settings),
    openingHoursSpecification: settings.hours.flatMap((slot, index) =>
      slot
        ? [{ "@type": "OpeningHoursSpecification", dayOfWeek: SCHEMA_DAYS[index], opens: slot.open, closes: slot.close }]
        : [],
    ),
  };

  return (
    <div data-site={site} className="flex min-h-dvh flex-col bg-white text-ink max-md:pb-[4.625rem]">
      <a
        href="#contenu"
        className="btn btn-action fixed left-4 top-4 z-50 -translate-y-24 focus:translate-y-0"
      >
        Aller au contenu
      </a>
      {settings.notice && <p className="bg-sun px-5 py-2.5 text-center text-sm font-semibold">{settings.notice}</p>}
      <div className="relative flex flex-1 flex-col">
        <SiteHeader site={site} phone={settings.phone} />
        <main id="contenu" className="flex-1">
          {children}
        </main>
      </div>
      <SiteFooter site={site} settings={settings} />
      <CallBar phone={settings.phone} booking={SITES[site].booking} />
      <script
        type="application/ld+json"
        // « < » est échappé : un réglage saisi ne peut pas refermer la balise.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(business).replace(/</g, "\\u003c") }}
      />
    </div>
  );
}
