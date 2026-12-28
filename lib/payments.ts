import "server-only";
import { after } from "next/server";
import Stripe from "stripe";
import { db } from "@/lib/db";
import { formatEuros } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import { tellGarage, tellOrder } from "@/lib/notify";
import { OrderError, restock } from "@/lib/orders";
import { SITE_URL } from "@/lib/site-url";
import { orderPath } from "@/lib/sites";
import { getStripe, isPaymentReady } from "@/lib/stripe";
import { isPaid } from "@/lib/terms";

/** Stripe refuse moins de trente minutes. Une de plus, pour l'écart entre les deux horloges. */
const SESSION_MIN = 31;

/** Ouvre la page de paiement d'une commande dont le stock est déjà tenu. */
export async function openCheckout(orderId: string) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  const back = `${SITE_URL}${orderPath(order.token)}`;
  const session = await getStripe().checkout.sessions.create(
    {
      mode: "payment",
      // La carte répond tout de suite, Apple Pay et Google Pay compris : jamais de commande entre deux.
      allowed_payment_method_types: ["card"],
      locale: "fr",
      line_items: order.items.map((item) => ({
        quantity: item.quantity,
        price_data: { currency: "eur", unit_amount: item.unitCents, product_data: { name: item.name } },
      })),
      customer_email: order.contactEmail || undefined,
      client_reference_id: order.id,
      metadata: { orderId: order.id, numero: String(order.number) },
      payment_intent_data: { description: `Commande n° ${order.number}`, metadata: { orderId: order.id } },
      expires_at: Math.floor(Date.now() / 1000) + SESSION_MIN * 60,
      success_url: `${back}?paiement=retour`,
      cancel_url: `${back}?paiement=interrompu`,
    },
    { idempotencyKey: `commande-${order.id}` },
  );
  await db.order.update({ where: { id: order.id }, data: { stripeSessionId: session.id } });
  return session.url!;
}

/**
 * Met la commande d'accord avec Stripe. Appelée par le webhook, au retour du client et par le ménage :
 * elle peut passer dix fois, le résultat est le même.
 */
export async function settleSession(sessionId: string) {
  const session = await getStripe().checkout.sessions.retrieve(sessionId);
  const orderId = session.metadata?.orderId;
  if (!orderId) return;
  const paid = session.payment_status === "paid";
  if (!paid && session.status !== "expired") return;

  const change = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order || (order.stripeSessionId && order.stripeSessionId !== session.id)) return null;
    if (paid) {
      if (order.paidAt) return null;
      if (session.amount_total !== order.totalCents) throw new Error(`Montant inattendu pour la commande ${order.number}`);
      await tx.order.update({
        where: { id: orderId },
        data: {
          paidAt: new Date(),
          stripeSessionId: session.id,
          stripePaymentId: idOf(session.payment_intent),
          // Une commande annulée entre-temps le reste : elle apparaît « à rembourser » au back-office.
          ...(order.status === "PAIEMENT" && { status: "NOUVELLE" as const }),
        },
      });
      return "paid";
    }
    if (order.status !== "PAIEMENT") return null;
    await restock(tx, order.items);
    await tx.order.update({ where: { id: orderId }, data: { status: "ANNULEE" } });
    return "released";
  });
  // Après la réponse : une boîte mail lente ne fait attendre ni le client ni Stripe.
  if (change === "paid") {
    after(() => tellOrder(orderId, "placed"));
    // Remboursée depuis Stripe avant que ce paiement nous parvienne : les pneus ne partent pas pour rien.
    await syncRefunds(orderId).catch((error) => console.error("Remboursements non relus", orderId, error));
  }
  return change;
}

const idOf = (value: string | { id: string } | null) => (typeof value === "string" ? value : (value?.id ?? null));

/** Le client renonce sur la page de Stripe : la session se ferme d'abord là-bas, le stock revient ensuite. */
export async function abandonCheckout(sessionId: string) {
  try {
    await getStripe().checkout.sessions.expire(sessionId);
  } catch (error) {
    // Déjà payée ou déjà expirée : la relecture ci-dessous tranche.
    console.warn("Session de paiement déjà close", error instanceof Error ? error.message : error);
  }
  return settleSession(sessionId);
}

/** Filet de sécurité quand un message de Stripe s'est perdu : on relit les paiements restés ouverts. */
export async function settleStalePayments() {
  const limit = new Date(Date.now() - (SESSION_MIN + 4) * 60_000);
  const orders = await db.order.findMany({
    where: { status: "PAIEMENT", createdAt: { lt: limit } },
    select: { id: true, stripeSessionId: true },
    take: 20,
  });
  for (const { id, stripeSessionId } of orders) {
    try {
      if (stripeSessionId && isPaymentReady()) await settleSession(stripeSessionId);
      else if (!stripeSessionId) await dropUnopened(id);
    } catch (error) {
      console.error("Paiement resté en suspens", id, error);
    }
  }
}

/** La page de paiement ne s'est jamais ouverte : la commande s'annule et le stock revient. */
export async function dropUnopened(orderId: string) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (order?.status !== "PAIEMENT" || order.stripeSessionId) return;
    await restock(tx, order.items);
    await tx.order.update({ where: { id: orderId }, data: { status: "ANNULEE" } });
  });
}

/**
 * Rend tout ou partie. Rendre tout annule la commande si les articles ne sont pas encore partis.
 * `seen` est la somme déjà rendue affichée à l'écran : une réponse perdue puis un second clic ne rendent pas deux fois.
 */
export async function refundOrder(orderId: string, cents?: number, seen?: number) {
  const order = await db.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { invoices: { where: ACTIVE_INVOICE, select: { number: true } } },
  });
  if (seen !== undefined && order.refundedCents !== seen) {
    throw new OrderError(`${formatEuros(order.refundedCents)} sont déjà rendus sur cette commande. Vérifiez la somme avant de continuer.`);
  }
  if (!isPaid(order) || !order.stripePaymentId) throw new OrderError("Cette commande n'a pas de paiement en ligne à rendre.");
  if (order.invoices.length) {
    throw new OrderError(`Annulez d'abord la facture ${order.invoices[0].number} par un avoir, puis remboursez.`);
  }
  const left = order.totalCents - order.refundedCents;
  const amount = cents ?? left;
  if (!Number.isInteger(amount) || amount < 1 || amount > left) throw new OrderError(`Il reste ${formatEuros(left)} à rendre, pas plus.`);
  // Stripe rejoue la même réponse pour la même clé : un essai refusé doit donc changer de numéro.
  const nextTry = () => db.order.updateMany({ where: { id: order.id, refundTry: order.refundTry }, data: { refundTry: { increment: 1 } } });
  try {
    const refund = await getStripe().refunds.create(
      { payment_intent: order.stripePaymentId, amount },
      { idempotencyKey: `remboursement-${order.id}-${order.refundTry}` },
    );
    if (refund.status === "failed" || refund.status === "canceled") {
      await nextTry();
      throw new OrderError("La banque a refusé ce remboursement. Réessayez, ou passez par le tableau de bord de Stripe.");
    }
  } catch (error) {
    const { StripeIdempotencyError, StripeInvalidRequestError } = Stripe.errors;
    const refused = error instanceof StripeInvalidRequestError;
    // Coupure, panne ou premier essai encore en cours : l'argent est peut-être parti, le prochain essai garde la même clé.
    if (!refused && !(error instanceof StripeIdempotencyError)) throw error;
    // Peut-être déjà rendu, ici ou depuis le tableau de bord : on se remet d'accord avant de changer de clé.
    const agreed = await syncRefunds(order.id).then(() => true, () => false);
    if (refused || agreed) await nextTry();
    if (!refused) throw error;
    console.error("Remboursement refusé par Stripe", error.message);
    throw new OrderError("Stripe refuse ce remboursement. Vérifiez le solde et la commande dans son tableau de bord.");
  }
  await syncRefunds(order.id);
}

const ACTIVE_INVOICE = { kind: "FACTURE", creditedById: null } satisfies Prisma.InvoiceWhereInput;

/**
 * Relit chez Stripe tout ce qui a été rendu, y compris depuis son tableau de bord : des messages perdus
 * ou arrivés dans le désordre donnent le même résultat.
 */
async function syncRefunds(orderId: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, select: { stripePaymentId: true, refundTry: true } });
    if (!order.stripePaymentId) return;
    // Hors transaction : un Stripe lent ne garde ni verrou ni connexion à la base.
    const { data } = await getStripe().refunds.list({ payment_intent: order.stripePaymentId, limit: 100 });
    const given = data.filter(({ status }) => status !== "failed" && status !== "canceled");
    if (await applyRefunds(orderId, given, order.refundTry)) return;
  }
  throw new Error(`Remboursements de la commande ${orderId} non relus`);
}

/** Faux si la commande a bougé depuis la lecture : il faut relire Stripe. */
async function applyRefunds(orderId: string, refunds: Pick<Stripe.Refund, "amount" | "created">[], seenTry: number) {
  const refundedCents = refunds.reduce((sum, { amount }) => sum + amount, 0);
  const change = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { items: true, invoices: { where: ACTIVE_INVOICE, select: { number: true } } },
    });
    if (order.refundTry !== seenTry) return null;
    const given = refundedCents - order.refundedCents;
    if (given !== 0) {
      // Seul un remboursement fait après la rétractation la règle, et un refus de la banque la rouvre.
      const { withdrawnAt } = order;
      const due = withdrawnAt !== null && !refunds.some(({ created }) => created >= Math.floor(withdrawnAt.getTime() / 1000));
      const all = refundedCents >= order.totalCents;
      // Des pneus déjà repartis ne reviennent en rayon que si quelqu'un les y remet.
      const cancels = all && (order.status === "NOUVELLE" || order.status === "PRETE");
      if (cancels) await restock(tx, order.items);
      await tx.order.update({
        where: { id: orderId },
        data: {
          refundedCents,
          refundedAt: all ? new Date() : null,
          refundFailedAt: given < 0 ? new Date() : null,
          refundTry: { increment: 1 },
          withdrawalDue: due,
          ...(cancels && { status: "ANNULEE" as const }),
        },
      });
    }
    return { given, number: order.number, invoice: order.invoices[0]?.number };
  });
  if (!change) return false;
  const { given, number, invoice } = change;
  const page = `/admin/commandes?numero=${number}`;
  if (given < 0) {
    after(() => tellGarage("CENTRALE", `Remboursement refusé, commande n° ${number}`, [`La banque a renvoyé ${formatEuros(-given)}. La somme est encore à rendre au client.`], page));
  } else if (given > 0) {
    after(async () => {
      await tellOrder(orderId, "refunded", { cents: given });
      if (invoice) await tellGarage("CENTRALE", `Facture ${invoice} à corriger`, [`La commande n° ${number} vient d'être remboursée alors qu'elle est facturée. Annulez la facture par un avoir.`], page);
    });
  }
  return true;
}

/** Un message de remboursement a pu se perdre : on relit chaque soir les ventes et les remboursements du mois. */
export async function recheckRefunds() {
  if (!isPaymentReady()) return;
  const since = new Date(Date.now() - 30 * 86_400_000);
  const orders = await db.order.findMany({
    where: { stripePaymentId: { not: null }, OR: [{ paidAt: { gt: since } }, { refundedAt: { gt: since } }] },
    select: { id: true },
    orderBy: { paidAt: "desc" },
    take: 100,
  });
  for (const { id } of orders) await syncRefunds(id).catch((error) => console.error("Remboursements non relus", id, error));
}

/** Remboursement fait, ou rejeté, ici ou depuis le tableau de bord de Stripe. */
export async function followRefund(refund: Stripe.Refund) {
  const paymentId = idOf(refund.payment_intent);
  if (!paymentId) return;
  const order = await db.order.findFirst({ where: { stripePaymentId: paymentId }, select: { id: true } });
  if (order) await syncRefunds(order.id);
}

/** Le mail de confirmation porte les conditions de vente, il est obligatoire : on le renvoie s'il n'est pas parti. */
export async function confirmLate() {
  const orders = await db.order.findMany({
    where: { paidAt: { gt: new Date(Date.now() - 7 * 86_400_000), lt: new Date(Date.now() - 10 * 60_000) }, refundedAt: null, confirmedAt: null, status: { not: "ANNULEE" } },
    select: { id: true },
    take: 20,
  });
  for (const { id } of orders) await tellOrder(id, "placed", { again: true });
}
