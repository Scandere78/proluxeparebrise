import "server-only";
import { readSeller } from "@/lib/seller";
import { getSettings } from "@/lib/settings";
import { SITE_URL } from "@/lib/site-url";
import { SITES, WITHDRAW_PATH } from "@/lib/sites";
import { WITHDRAW_DAYS } from "@/lib/terms";

export type Clause = { title: string; paragraphs: string[]; boxed?: boolean };

/** Encadré imposé tel quel par l'annexe à l'article D. 211-2 du code de la consommation : ne pas le reformuler. */
const LEGAL_WARRANTY = [
  "Le consommateur dispose d'un délai de deux ans à compter de la délivrance du bien pour obtenir la mise en œuvre de la garantie légale de conformité en cas d'apparition d'un défaut de conformité. Durant ce délai, le consommateur n'est tenu d'établir que l'existence du défaut de conformité et non la date d'apparition de celui-ci.",
  "Lorsque le contrat de vente du bien prévoit la fourniture d'un contenu numérique ou d'un service numérique de manière continue pendant une durée supérieure à deux ans, la garantie légale est applicable à ce contenu numérique ou ce service numérique tout au long de la période de fourniture prévue. Durant ce délai, le consommateur n'est tenu d'établir que l'existence du défaut de conformité affectant le contenu numérique ou le service numérique et non la date d'apparition de celui-ci.",
  "La garantie légale de conformité emporte obligation pour le professionnel, le cas échéant, de fournir toutes les mises à jour nécessaires au maintien de la conformité du bien.",
  "La garantie légale de conformité donne au consommateur droit à la réparation ou au remplacement du bien dans un délai de trente jours suivant sa demande, sans frais et sans inconvénient majeur pour lui.",
  "Si le bien est réparé dans le cadre de la garantie légale de conformité, le consommateur bénéficie d'une extension de six mois de la garantie initiale.",
  "Si le consommateur demande la réparation du bien, mais que le vendeur impose le remplacement, la garantie légale de conformité est renouvelée pour une période de deux ans à compter de la date de remplacement du bien.",
  "Le consommateur peut obtenir une réduction du prix d'achat en conservant le bien ou mettre fin au contrat en se faisant rembourser intégralement contre restitution du bien, si :",
  "1° Le professionnel refuse de réparer ou de remplacer le bien ;",
  "2° La réparation ou le remplacement du bien intervient après un délai de trente jours ;",
  "3° La réparation ou le remplacement du bien occasionne un inconvénient majeur pour le consommateur, notamment lorsque le consommateur supporte définitivement les frais de reprise ou d'enlèvement du bien non conforme, ou s'il supporte les frais d'installation du bien réparé ou de remplacement ;",
  "4° La non-conformité du bien persiste en dépit de la tentative de mise en conformité du vendeur restée infructueuse.",
  "Le consommateur a également droit à une réduction du prix du bien ou à la résolution du contrat lorsque le défaut de conformité est si grave qu'il justifie que la réduction du prix ou la résolution du contrat soit immédiate. Le consommateur n'est alors pas tenu de demander la réparation ou le remplacement du bien au préalable.",
  "Le consommateur n'a pas droit à la résolution de la vente si le défaut de conformité est mineur.",
  "Toute période d'immobilisation du bien en vue de sa réparation ou de son remplacement suspend la garantie qui restait à courir jusqu'à la délivrance du bien remis en état.",
  "Les droits mentionnés ci-dessus résultent de l'application des articles L. 217-1 à L. 217-32 du code de la consommation.",
  "Le vendeur qui fait obstacle de mauvaise foi à la mise en œuvre de la garantie légale de conformité encourt une amende civile d'un montant maximal de 300 000 euros, qui peut être porté jusqu'à 10 % du chiffre d'affaires moyen annuel (article L. 241-5 du code de la consommation).",
  "Le consommateur bénéficie également de la garantie légale des vices cachés en application des articles 1641 à 1649 du code civil, pendant une durée de deux ans à compter de la découverte du défaut. Cette garantie donne droit à une réduction de prix si le bien est conservé ou à un remboursement intégral contre restitution du bien.",
];

/** Un seul texte pour la page et pour la copie jointe au mail. Toute modification change aussi `TERMS_VERSION`. */
export async function readTerms(): Promise<Clause[]> {
  const [settings, seller] = await Promise.all([getSettings("CENTRALE"), readSeller("CENTRALE")]);
  const { name } = SITES.CENTRALE;
  const contact = `${settings.phone}, ${settings.email}`;
  const workshop = `${settings.addressLine}, ${settings.city}`;
  return [
    { title: "Le vendeur", paragraphs: [...seller, `Atelier et retrait : ${workshop}.`, `Contact : ${contact}.`] },
    {
      title: "Ce que couvrent ces conditions",
      paragraphs: [
        `Elles s'appliquent aux articles payés en ligne sur ce site par un particulier et retirés à l'atelier de ${name}. Une réservation sans paiement n'est pas une vente : elle se conclut à l'atelier, au moment du retrait.`,
      ],
    },
    {
      title: "Articles et prix",
      paragraphs: [
        "Chaque fiche indique la taille, l'état neuf ou d'occasion et, pour un pneu neuf, l'étiquette européenne. En cas de doute sur la taille, vérifiez le flanc de votre pneu actuel ou appelez l'atelier.",
        "Les prix sont en euros, toutes taxes comprises, pour l'article seul. Le montage n'est pas compris : son tarif est affiché sur la page Atelier et se règle sur place.",
      ],
    },
    {
      title: "Commande et paiement",
      paragraphs: [
        "Vous vérifiez votre panier, vous acceptez ces conditions, puis vous payez par carte sur la page sécurisée de Stripe. Le garage ne voit jamais votre numéro de carte.",
        "La vente est conclue quand le paiement est accepté. Un mail récapitule la commande et contient une copie de ces conditions. Les articles sont tenus de côté pendant le paiement, puis remis en vente s'il n'aboutit pas.",
      ],
    },
    {
      title: "Retrait",
      paragraphs: [
        "Les articles se retirent à l'atelier, aux heures d'ouverture. Vous recevez un message quand la commande est prête, au plus tard trente jours après la commande.",
        "Passé ce délai, vous pouvez nous demander de vous la remettre dans un délai supplémentaire raisonnable, puis mettre fin au contrat si elle n'est toujours pas prête. Vous êtes alors remboursé sous quatorze jours.",
      ],
    },
    {
      title: "Changer d'avis",
      paragraphs: [
        `Vous avez ${WITHDRAW_DAYS} jours après le retrait pour renoncer à votre commande, sans donner de raison. Vous pouvez aussi renoncer avant de la retirer.`,
        `Le plus simple : la page « Renoncer au contrat ici », ${SITE_URL}${WITHDRAW_PATH}. Vous pouvez aussi nous écrire à ${settings.email} ou à ${workshop}, avec le modèle ci-dessous ou vos propres mots.`,
        "Rapportez ensuite les articles à l'atelier au plus tard quatorze jours après nous avoir prévenus. Le trajet reste à votre charge.",
        "Nous vous remboursons la totalité sur la carte utilisée, sous quatorze jours après votre message. Nous pouvons attendre d'avoir récupéré les articles, ou la preuve de leur envoi.",
        "Si les articles ont servi au-delà de ce qu'il faut pour les examiner, une somme peut vous être demandée pour la perte de valeur.",
      ],
    },
    {
      title: "Modèle de rétractation",
      paragraphs: [
        `À l'attention de ${name}, ${workshop}, ${settings.email} :`,
        "Je vous notifie par la présente ma rétractation du contrat portant sur la vente du bien ci-dessous :",
        "Commande n° (à compléter), commandée le (à compléter), reçue le (à compléter).",
        "Nom, adresse, date, et signature si vous l'envoyez sur papier.",
      ],
    },
    { title: "Garanties légales", paragraphs: LEGAL_WARRANTY, boxed: true },
    {
      title: "Une réclamation",
      paragraphs: [
        `Écrivez-nous d'abord : ${contact}.`,
        ...(settings.mediator
          ? [`Sans solution, vous pouvez saisir gratuitement le médiateur de la consommation : ${settings.mediator}${settings.mediatorUrl ? `, ${settings.mediatorUrl}` : ""}.`]
          : []),
        "Le droit français s'applique. Vous pouvez aussi saisir le tribunal de votre domicile.",
      ],
    },
  ];
}
