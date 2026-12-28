import Link from "next/link";
import { saveSettings } from "@/app/actions/admin";
import { AdminForm, AdminInput, AdminTextarea, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { IssuerForm } from "@/components/admin/issuer-form";
import { ClosedDaysField } from "@/components/admin/closed-days-field";
import { Connections } from "@/components/admin/connections";
import { LoanCars } from "@/components/admin/loan-cars";
import { HoursField } from "@/components/admin/hours-field";
import { PasswordForm } from "@/components/admin/password-form";
import { SignOut } from "@/components/admin/sign-out";
import { readGarage } from "@/lib/admin/garage";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { isMailReady } from "@/lib/mail";
import { getSettings } from "@/lib/settings";
import { SITES } from "@/lib/sites";
import { siteSchema } from "@/lib/validation";

type Props = { searchParams: Promise<{ site?: string }> };

export default async function SettingsPage({ searchParams }: Props) {
  await requireAdmin();
  const site = siteSchema.safeParse((await searchParams).site).data ?? (await readGarage()) ?? "PROLUXE";
  const [settings, issuer] = await Promise.all([getSettings(site), db.issuer.findUnique({ where: { site } })]);

  return (
    <>
      <h1 className="title title-lg">Réglages</h1>
      <nav aria-label="Garage à régler" className="segments mt-6">
        {(["PROLUXE", "CENTRALE"] as const).map((key) => (
          <Link key={key} href={`/admin/reglages?site=${key}`} aria-current={key === site ? "true" : undefined}>
            {SITES[key].name}
          </Link>
        ))}
      </nav>
      <AdminForm key={site} action={saveSettings} className="mt-8 grid gap-5 sm:grid-cols-2">
        <input type="hidden" name="site" value={site} />
        <AdminInput label="Téléphone" name="phone" type="tel" defaultValue={settings.phone} />
        <AdminInput label="E-mail" name="email" type="email" defaultValue={settings.email} />
        <AdminInput label="Adresse" name="addressLine" defaultValue={settings.addressLine} />
        <AdminInput label="Code postal et ville" name="city" defaultValue={settings.city} />
        <AdminInput
          label="Bandeau d'information"
          name="notice"
          maxLength={140}
          defaultValue={settings.notice}
          hint="Affiché en haut du site. Vide, il disparaît. Exemple : fermé le 1er mai."
          className="sm:col-span-2"
        />
        <AdminInput
          label="Titre de l'offre"
          name="offerTitle"
          maxLength={60}
          defaultValue={settings.offerTitle}
          hint="Vide, l'offre disparaît du site."
        />
        <AdminInput label="Conditions de l'offre" name="offerText" maxLength={160} defaultValue={settings.offerText} />
        <HoursField hours={settings.hours} />
        <AdminInput
          label="Voitures en même temps"
          name="bays"
          inputMode="numeric"
          defaultValue={settings.bays}
          hint="Au-delà, le créneau n'est plus proposé en ligne."
        />
        <label className="flex min-h-11 cursor-pointer items-center gap-3 self-center">
          <input type="checkbox" name="openHolidays" defaultChecked={settings.openHolidays} className="size-5" />
          Ouvert les jours fériés
        </label>
        <ClosedDaysField days={settings.closedDays} />
        <AdminInput
          label="Note Google"
          name="googleRating"
          placeholder="4,9"
          defaultValue={settings.googleRating}
          hint="Recopiez la note réelle de votre fiche."
        />
        <AdminInput label="Nombre d'avis Google" name="googleCount" inputMode="numeric" defaultValue={settings.googleCount} />
        <AdminInput
          label="Lien de la fiche Google"
          name="googleUrl"
          type="url"
          defaultValue={settings.googleUrl}
          className="sm:col-span-2"
        />
        <AdminTextarea
          label="Tarifs affichés"
          name="rates"
          rows={6}
          defaultValue={settings.rates}
          hint="Un prix par ligne, exemple : Pneu runflat : 30 € par pneu. Vide, la grille disparaît du site."
          className="sm:col-span-2"
        />
        <AdminInput
          label="Médiateur de la consommation"
          name="mediator"
          maxLength={300}
          defaultValue={settings.mediator}
          hint="Nom et adresse. La loi l'impose pour vendre à des particuliers."
        />
        <AdminInput label="Site du médiateur" name="mediatorUrl" type="url" placeholder="https://" defaultValue={settings.mediatorUrl} />
        <div className="flex flex-wrap items-center gap-5 sm:col-span-2">
          <SubmitButton>Mettre le site à jour</SubmitButton>
          <FormStatus />
        </div>
      </AdminForm>
      <section id="pret" className="mt-20 border-t border-line pt-12">
        <h2 className="title title-md mb-6">Voitures de prêt</h2>
        <LoanCars key={site} site={site} />
      </section>
      <section id="branchements" className="mt-20 border-t border-line pt-12">
        <h2 className="title title-md mb-6">Branchements</h2>
        <Connections />
      </section>
      <section id="factures" className="mt-20 border-t border-line pt-12">
        <h2 className="title title-md">Factures de {SITES[site].name}</h2>
        <p className="mb-8 mt-2 max-w-prose text-dim">
          Imprimé sur chaque facture. Vérifiez ces lignes avec votre comptable ou votre extrait Kbis avant la première.{" "}
          {isMailReady(site)
            ? "La boîte mail est reliée, l'envoi automatique fonctionne."
            : "La boîte mail n'est pas encore reliée : les factures se créent, mais ne partent pas toutes seules."}
        </p>
        <IssuerForm key={site} site={site} issuer={issuer} />
      </section>
      <section className="mt-20 border-t border-line pt-12">
        <h2 className="title title-md mb-6">Mot de passe</h2>
        <PasswordForm />
      </section>
      <div className="mt-14 flex flex-wrap items-center gap-4 border-t border-line pt-8 max-md:hidden">
        <Link href={site === "PROLUXE" ? "/" : "/centrale-des-pneus"} className="btn btn-line">
          Voir le site
        </Link>
        <SignOut />
      </div>
    </>
  );
}
