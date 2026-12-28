import { revalidatePath, revalidateTag } from "next/cache";
import type Stripe from "stripe";
import { CATALOG_TAG } from "@/lib/catalog";
import { followRefund, settleSession } from "@/lib/payments";
import { getStripe, isPaymentReady } from "@/lib/stripe";

/** Stripe prévient ici qu'un paiement a abouti, expiré ou été rendu. Une erreur renvoie 500 : il recommencera. */
export async function POST(request: Request) {
  if (!isPaymentReady()) return new Response("Paiement non branché", { status: 503 });
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      await request.text(),
      request.headers.get("stripe-signature") ?? "",
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch {
    return new Response("Signature refusée", { status: 400 });
  }
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.expired":
      await settleSession(event.data.object.id);
      break;
    case "refund.created":
    case "refund.updated":
    case "refund.failed":
      await followRefund(event.data.object);
      break;
    default:
      return Response.json({ ignored: event.type });
  }
  revalidateTag(CATALOG_TAG);
  revalidatePath("/admin", "layout");
  return Response.json({ received: true });
}
