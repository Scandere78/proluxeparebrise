import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CallButton } from "@/components/site/call-button";
import { mapsHref } from "@/components/site/site-footer";
import { PageTop } from "@/components/site/page-top";
import { ForgetCart } from "@/components/tracking/forget-cart";
import { OrderActions } from "@/components/tracking/order-actions";
import { TrackLine } from "@/components/tracking/track-line";
import { bookingFor } from "@/lib/centrale-content";
import { db } from "@/lib/db";
import { formatEuros } from "@/lib/format";
import { settleSession } from "@/lib/payments";
import { getSettings } from "@/lib/settings";
import { SITES, TERMS_PATH, WITHDRAW_PATH, orderPath } from "@/lib/sites";
import { isPaymentReady } from "@/lib/stripe";
import { canWithdraw, isPaid } from "@/lib/terms";
import { tokenSchema } from "@/lib/validation";

export const metadata: Metadata = { title: "Votre commande", robots: { index: false, follow: false } };

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ paiement?: string }> };

const read = (token: string) => db.order.findUnique({ where: { token }, include: { items: true } });

export default async function OrderPage({ params, searchParams }: Props) {
  const { token } = await params;
  const { paiement } = await searchParams;
  if (!tokenSchema.safeParse(token).success) notFound();
  let order = await read(token);
  if (!order) notFound();

  // Le client revient parfois avant le message de Stripe : on lui demande directement.
  if (paiement === "retour" && order.status === "PAIEMENT" && order.stripeSessionId && isPaymentReady()) {
    try {
      await settleSession(order.stripeSessionId);
      order = (await read(token)) ?? order;
    } catch (error) {
      console.error("Paiement non relu au retour du client", error);
    }
  }

  const settings = await getSettings("CENTRALE");
  const paid = isPaid(order);
  const waiting = order.status === "PAIEMENT";
  const cancelled = order.status === "ANNULEE";
  const step = order.status === "RETIREE" ? 2 : order.status === "PRETE" ? 1 : 0;
  const [title, text] = order.refundedAt
    ? ["Commande remboursée", "La somme revient sur la carte utilisée, sous quelques jours selon votre banque."]
    : order.withdrawalDue
      ? ["Rétractation reçue", "Nous vous remboursons sur la carte utilisée, sous quatorze jours."]
      : cancelled
        ? paid
          ? ["Commande annulée", "Votre paiement va vous être rendu. L'atelier s'en occupe."]
          : ["Commande annulée", "Rien ne vous a été débité."]
        : waiting
          ? paiement === "retour"
            ? ["Paiement en cours de vérification", "Rechargez cette page dans un instant."]
            : ["Paiement interrompu", "Vos articles sont mis de côté une demi-heure, le temps de payer."]
          : step === 2
            ? ["Commande retirée", "Merci, et bonne route."]
            : step === 1
              ? ["Votre commande est prête", "Vous pouvez venir la chercher."]
              : paid
                ? order.withdrawnAt
                  ? ["Rétractation réglée", `Nous vous avons rendu ${formatEuros(order.refundedCents)} sur la carte utilisée. Le reste de la commande suit son cours.`]
                  : ["Merci, c'est payé", "On prépare votre commande et on vous prévient dès qu'elle est prête."]
                : ["C'est mis de côté", "On vous appelle pour confirmer le retrait. Vous payez sur place."];

  return (
    <>
      {!waiting && <ForgetCart page={orderPath(token)} paid={!cancelled} />}
      <PageTop title={title}>
        <p>{text}</p>
      </PageTop>
      <div className="wrap grid gap-12 py-12 lg:grid-cols-[1fr_20rem] lg:gap-20 lg:py-16">
        <div className="space-y-10">
          {!waiting && !cancelled && !order.withdrawalDue && <TrackLine steps={["En préparation", "Prête", "Retirée"]} current={step} />}
          <section>
            <h2 className="title title-md">Commande n° {order.number}</h2>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {order.items.map((item) => (
                <li key={item.id} className="flex justify-between gap-6 py-3">
                  <span>
                    {item.quantity} × {item.name}
                  </span>
                  <b className="tabular-nums">{formatEuros(item.unitCents * item.quantity)}</b>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex items-baseline justify-between gap-6 text-lg">
              {order.refundedAt ? "Remboursé" : paid ? "Payé par carte" : cancelled ? "Total" : waiting ? "À payer" : "À régler à l'atelier"}
              <span className="price text-3xl">{formatEuros(order.totalCents)}</span>
            </p>
            {order.refundedCents > 0 && !order.refundedAt && (
              <p className="mt-2 flex justify-between gap-6 text-dim">
                Dont remboursé
                <b className="tabular-nums text-ink">{formatEuros(order.refundedCents)}</b>
              </p>
            )}
          </section>
          {(waiting || (!paid && step < 2 && !cancelled)) && <OrderActions token={token} waiting={waiting} />}
          {order.withFitting && !cancelled && !waiting && step < 2 && (
            <section>
              <h2 className="title title-md">Le montage</h2>
              <p className="mb-4 mt-2">Choisissez votre horaire, vos pneus seront prêts à poser.</p>
              <Link href={bookingFor("Montage de pneus")} className="btn btn-action">
                Réserver le montage
              </Link>
            </section>
          )}
          {canWithdraw(order) && (
            <p className="max-w-prose text-dim">
              Vous pouvez changer d&apos;avis jusqu&apos;à quatorze jours après le retrait.{" "}
              <Link href={`${WITHDRAW_PATH}?commande=${order.number}`} className="link text-ink">
                Renoncer au contrat ici
              </Link>
            </p>
          )}
          {order.termsVersion && (
            <Link href={TERMS_PATH} className="link inline-block">
              Conditions de vente
            </Link>
          )}
        </div>
        <aside className="space-y-6 lg:border-l lg:border-line lg:pl-10">
          <address className="not-italic">
            <b>{SITES.CENTRALE.name}</b>
            <br />
            {settings.addressLine}
            <br />
            {settings.city}
          </address>
          <a href={mapsHref("CENTRALE", settings)} target="_blank" rel="noreferrer" className="link block">
            Voir l&apos;itinéraire
          </a>
          <CallButton phone={settings.phone} className="btn-action" />
        </aside>
      </div>
    </>
  );
}
