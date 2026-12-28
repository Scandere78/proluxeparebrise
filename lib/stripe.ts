import "server-only";
import Stripe from "stripe";

let client: Stripe | undefined;

/** Les deux clés vont ensemble : sans la signature, un paiement ne serait jamais confirmé tout seul. */
export const isPaymentReady = () => Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);

export const isTestPayment = () => /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? "");

export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("Clé Stripe absente");
  // Un faux Stripe pour les essais, seulement sur la machine du développeur.
  const local = /^localhost:(\d+)$/.exec(process.env.STRIPE_LOCAL_HOST ?? "");
  return (client ??= new Stripe(process.env.STRIPE_SECRET_KEY, {
    timeout: 15_000,
    maxNetworkRetries: 2,
    ...(local && { host: "localhost", port: Number(local[1]), protocol: "http" as const }),
  }));
}
