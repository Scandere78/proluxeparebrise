import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { mapsHref } from "@/components/site/site-footer";
import { CallButton } from "@/components/site/call-button";
import { PageTop } from "@/components/site/page-top";
import { AppointmentActions } from "@/components/tracking/appointment-actions";
import { PhotoUpload } from "@/components/tracking/photo-upload";
import { TrackLine } from "@/components/tracking/track-line";
import { minutesFor } from "@/lib/booking";
import { MAX_CAR_PHOTOS } from "@/lib/car-photo";
import { db } from "@/lib/db";
import type { Site } from "@/lib/generated/prisma/enums";
import { spokenDate } from "@/lib/notify";
import { getSettings } from "@/lib/settings";
import { SITES } from "@/lib/sites";
import { tokenSchema } from "@/lib/validation";

export const trackingMetadata: Metadata = { title: "Votre rendez-vous", robots: { index: false, follow: false } };

const STEPS = ["Demandé", "Confirmé", "À l'atelier", "Prête"];
const PART_STEPS = ["Demandée", "Confirmée", "Trouvée", "Prête"];

const PHOTO_HELP = {
  PROLUXE: { title: "Montrez-nous le dégât", text: "Une photo de la vitre entière et une de près : on prépare le bon vitrage avant votre arrivée." },
  CENTRALE: { title: "Montrez-nous vos pneus", text: "Une photo du flanc, là où la taille est écrite : on vérifie avant votre arrivée." },
  PIECES: { title: "Montrez-nous l'ancienne pièce", text: "Une photo de la pièce, une autre de sa référence si vous la voyez : on cherche la bonne." },
};

/** La page du client, ouverte par le lien secret de son mail. */
export async function AppointmentTracking({ site, token }: { site: Site; token: string }) {
  if (!tokenSchema.safeParse(token).success) notFound();
  const a = await db.appointment.findFirst({
    where: { token, site },
    include: { loanCar: true, photos: { where: { byGarage: false }, select: { id: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!a) notFound();
  const settings = await getSettings(site);
  const when = a.scheduledAt && spokenDate(a.scheduledAt);
  const step = a.status === "NOUVEAU" ? 0 : a.status === "TERMINE" ? 3 : a.startedAt ? 2 : 1;
  const cancelled = a.status === "ANNULE";
  const isPart = site === "PIECES";
  const [title, text] = cancelled
    ? ["Rendez-vous annulé", "Vous pouvez en reprendre un quand vous voulez."]
    : a.pickedUpAt
      ? ["Merci de votre visite", isPart ? "Votre pièce vous a été remise. Un souci ? Appelez-nous." : "Votre voiture vous a été rendue. Un souci ? Appelez l'atelier."]
      : step === 3
        ? [isPart ? "Votre pièce est prête" : "Votre voiture est prête", "Vous pouvez venir la chercher."]
        : step === 2
          ? isPart
            ? ["On prépare votre pièce", "Cette page change dès qu'elle est prête."]
            : ["On s'occupe de votre voiture", "Cette page change dès que le travail est terminé."]
          : step === 1
            ? [`On vous attend ${when}`, isPart ? "Apportez l'ancienne pièce si vous l'avez." : "Pensez à la carte grise et, pour un vitrage, à votre attestation d'assurance."]
            : when
              ? [`On vous garde ${when}`, "L'atelier regarde votre demande et vous confirme l'horaire."]
              : [
                  "Votre demande est arrivée",
                  isPart
                    ? `On cherche la pièce, puis on vous ${a.byWriting ? "écrit" : "rappelle"} avec un prix.`
                    : `L'atelier vous ${a.byWriting ? "écrit" : "rappelle"} pour fixer un horaire et un prix.`,
                ];
  const early = !cancelled && step < 2;
  const details = [
    [isPart ? "Votre besoin" : "Prestation", a.service],
    ["Voiture", [a.vehicle, a.plate].filter(Boolean).join(", ")],
    ["Assurance", a.insurer],
    ["Voiture de prêt", a.loanCar ? a.loanCar.name : a.loanWanted ? "Demandée, à confirmer" : ""],
    ["Votre message", a.message],
  ].filter(([, value]) => value);

  return (
    <>
      <PageTop title={title}>
        <p>{text}</p>
      </PageTop>
      <div className="wrap grid gap-12 py-12 lg:grid-cols-[1fr_20rem] lg:gap-20 lg:py-16">
        <div className="space-y-10">
          {!cancelled && <TrackLine steps={isPart ? PART_STEPS : STEPS} current={step} />}
          {cancelled && (
            <Link href={SITES[site].booking} className="btn btn-action">
              Reprendre rendez-vous
            </Link>
          )}
          {early && (
            <div className="space-y-3">
              {step === 1 && (
                <a href={`/api/suivi/${token}/agenda`} className="btn btn-action">
                  Ajouter à mon agenda
                </a>
              )}
              <AppointmentActions token={token} isPart={isPart} hasDate={Boolean(when)} canPick={Boolean(when) || minutesFor(site, a.service) !== undefined} />
            </div>
          )}
          {early && (
            <section>
              <h2 className="title title-md">{PHOTO_HELP[site].title}</h2>
              <p className="mb-4 mt-2 max-w-prose text-dim">
                {PHOTO_HELP[site].text}
              </p>
              {a.photos.length > 0 && (
                <ul className="mb-4 flex flex-wrap gap-3">
                  {a.photos.map(({ id }, index) => (
                    <li key={id}>
                      {/* Photo privée : elle ne passe pas par l'optimiseur, qui la garderait en cache public. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/photos/${token}?photo=${id}`} alt={`Votre photo ${index + 1}`} className="size-28 rounded object-cover" />
                    </li>
                  ))}
                </ul>
              )}
              {a.photos.length < MAX_CAR_PHOTOS && <PhotoUpload to={`/api/photos/${token}`} label="Ajouter une photo" />}
            </section>
          )}
          <dl className="divide-y divide-line border-y border-line">
            {details.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-6 py-3">
                <dt className="text-dim">{label}</dt>
                <dd className="whitespace-pre-line text-right font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <aside className="space-y-6 lg:border-l lg:border-line lg:pl-10">
          <address className="not-italic">
            <b>{SITES[site].name}</b>
            <br />
            {settings.addressLine}
            <br />
            {settings.city}
          </address>
          <a href={mapsHref(site, settings)} target="_blank" rel="noreferrer" className="link block">
            Voir l&apos;itinéraire
          </a>
          <CallButton phone={settings.phone} className="btn-action" />
        </aside>
      </div>
    </>
  );
}
