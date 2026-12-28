import { Check, X } from "lucide-react";
import { db } from "@/lib/db";
import { isMailReady } from "@/lib/mail";
import { getSettings } from "@/lib/settings";
import { SITE_URL } from "@/lib/site-url";
import { isPaymentReady, isTestPayment } from "@/lib/stripe";

/** Ce qui est relié et ce qui manque avant d'ouvrir. Aucune clé n'est montrée, seulement sa présence. */
export async function Connections() {
  const [issuers, centrale, articles] = await Promise.all([
    db.issuer.findMany({ select: { site: true } }),
    getSettings("CENTRALE"),
    db.product.count({ where: { published: true } }),
  ]);
  const hasIssuer = (site: string) => issuers.some((issuer) => issuer.site === site);
  const rows: [string, boolean, string, string][] = [
    ["Adresse du site", SITE_URL.startsWith("https://"), SITE_URL.replace("https://", ""), "Site local, pas encore en ligne"],
    [
      "Paiement par carte",
      isPaymentReady(),
      isTestPayment() ? "Relié en mode essai : aucun vrai paiement" : "Relié",
      "Ajoutez les deux clés Stripe. En attendant, les clients règlent à l'atelier",
    ],
    ["Boîte mail Proluxe", isMailReady("PROLUXE"), "Reliée", "Les confirmations et les factures ne partent pas"],
    ["Boîte mail La Centrale", isMailReady("CENTRALE"), "Reliée", "Les confirmations et les factures ne partent pas"],
    ["Rappel de la veille", Boolean(process.env.CRON_SECRET), "Prêt, une fois par jour", "Ajoutez CRON_SECRET"],
    ["Identité Proluxe", hasIssuer("PROLUXE"), "Remplie", "Nécessaire pour facturer"],
    ["Identité La Centrale", hasIssuer("CENTRALE"), "Remplie", "Nécessaire pour facturer"],
    ["Médiateur de la consommation", centrale.mediator !== "", centrale.mediator, "Obligatoire pour vendre à des particuliers"],
    ["Boutique", articles > 0, `${articles} articles en vente`, "Aucun article en vente"],
  ];
  return (
    <ul className="divide-y divide-line border-y border-line">
      {rows.map(([name, ready, yes, no]) => (
        <li key={name} className="flex min-h-14 flex-wrap items-center gap-x-4 py-2.5">
          <span className={`grid size-7 place-items-center rounded-full ${ready ? "bg-[#1c7c3f] text-white" : "bg-line text-ink"}`}>
            {ready ? <Check aria-label="Prêt" className="size-4" /> : <X aria-label="Manque" className="size-4" />}
          </span>
          <span className="font-semibold sm:w-64">{name}</span>
          <span className="basis-full break-words pl-11 text-dim sm:flex-1 sm:basis-0 sm:pl-0">{ready ? yes : no}</span>
        </li>
      ))}
    </ul>
  );
}
