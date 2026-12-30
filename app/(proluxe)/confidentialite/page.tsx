import type { Metadata } from "next";
import { isAiReady } from "@/lib/ai";
import { getSettings } from "@/lib/settings";
import { SITE_KEYS, SITES } from "@/lib/sites";

export const revalidate = 3600;
export const metadata: Metadata = { title: "Confidentialité", alternates: { canonical: "/confidentialite" } };

export default async function PrivacyPage() {
  const mailboxes = await Promise.all(SITE_KEYS.map(async (site) => ({ name: SITES[site].name, email: (await getSettings(site)).email })));
  return (
    <article className="wrap max-w-3xl space-y-10 py-14 lg:py-20">
      <h1 className="title title-lg">Vos données</h1>
      <section className="space-y-3">
        <h2 className="title title-md">Ce que le garage garde</h2>
        <p>
          Pour un rendez-vous ou une réservation : votre nom, votre téléphone, et si vous les donnez, votre e-mail, votre
          adresse, votre plaque, votre assurance, votre message et les photos de votre voiture. Ces photos ne sont visibles que
          par l&apos;atelier et par vous, sur votre page de suivi.
        </p>
        <p>
          Elles servent à vous rappeler, à préparer votre venue et à établir votre facture. Elles ne sont ni vendues ni
          utilisées pour de la publicité.
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="title title-md">Qui les reçoit</h2>
        <p>
          Le garage que vous avez choisi, et ses prestataires techniques : Vercel pour le site, sa boîte mail pour les
          messages, et Stripe si vous payez par carte. Votre numéro de carte va directement chez Stripe, le garage ne le voit
          jamais.
          {isAiReady() &&
            " Groq, un service d'intelligence artificielle, lit les demandes que l'atelier écrit à son logiciel. Elles peuvent contenir votre nom, vos coordonnées et votre voiture, et être traitées aux États-Unis. Il ne décide rien : l'atelier valide chaque geste."}
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="title title-md">Combien de temps</h2>
        <p>
          Vos demandes sont gardées trois ans au plus après le dernier contact, les photos un an. Les factures le sont dix ans, comme la loi
          l&apos;impose.
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="title title-md">Sur votre appareil</h2>
        <p>
          Le site ne pose aucun cookie de suivi. Votre sélection d&apos;articles reste dans votre navigateur jusqu&apos;à la
          réservation. Pour bloquer les robots, une empreinte chiffrée de votre adresse réseau est gardée quelques minutes.
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="title title-md">Vos droits</h2>
        <p>
          Vous pouvez demander à voir, corriger ou effacer vos données en écrivant au garage concerné. Sans réponse satisfaisante,
          vous pouvez saisir la CNIL sur cnil.fr.
        </p>
        <ul>
          {mailboxes.map(({ name, email }) => (
            <li key={name}>
              {name} :{" "}
              <a href={`mailto:${email}`} className="link">
                {email}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
