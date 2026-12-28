import { telHref } from "@/lib/format";
import { workshops } from "@/lib/proluxe-content";
import type { SettingsData } from "@/lib/validation";

/** Les deux adresses, avec leurs propres numéros. */
export function Workshops({ settings }: { settings: SettingsData }) {
  return (
    <section className="on-dark bg-brand py-16 text-white lg:py-24">
      <div className="wrap">
        <h2 className="title title-lg">Nos deux ateliers</h2>
        <div className="mt-10 grid gap-12 md:grid-cols-2 md:gap-0">
          {workshops(settings).map(({ city, address, phones, map }) => (
            <div key={city} className="md:last:border-l md:last:border-white/30 md:last:pl-12 lg:last:pl-20">
              <h3 className="title text-[clamp(3rem,6vw,5rem)] text-sun">{city}</h3>
              <address className="mt-4 text-lg not-italic">
                {address.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </address>
              <p className="mt-5 grid justify-items-start gap-1">
                {phones.map((phone) => (
                  <a key={phone} href={telHref(phone)} className="py-1 text-2xl font-extrabold tabular-nums underline-offset-4 hover:underline">
                    {phone}
                  </a>
                ))}
              </p>
              <a href={map} target="_blank" rel="noreferrer" className="btn btn-white mt-6">
                Voir l&apos;itinéraire
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
