import Stripe from "stripe";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeStripe } from "./fake-stripe";

vi.mock("next/cache", () => ({
  revalidatePath: () => {},
  revalidateTag: () => {},
  unstable_cache: (read: unknown) => read,
}));
vi.mock("@/lib/auth", () => ({ requireAdmin: async () => ({ id: "atelier" }) }));
vi.mock("next/server", () => ({ after: (job: () => unknown) => void job() }));
vi.mock("@/lib/rate-limit", () => ({ allowVisitor: async () => true, allowEmail: async () => true }));

const { POST } = await import("@/app/api/stripe/route");
const { cancelOrder, withdraw } = await import("@/app/actions/tracking");
const { deleteCustomer } = await import("@/app/actions/admin");
const { ORDER_TO_REFUND } = await import("@/lib/admin/list");
const { db } = await import("@/lib/db");
const { createInvoice, createInvoiceFromOrder, creditInvoice } = await import("@/lib/invoices");
const { placeOrder, setOrderStatus } = await import("@/lib/orders");
const { abandonCheckout, openCheckout, refundOrder, settleSession, recheckRefunds, settleStalePayments } = await import("@/lib/payments");

const SECRET = "whsec_essai";
let stripe: Awaited<ReturnType<typeof startFakeStripe>>;
let productId = "";
const stock = async () => (await db.product.findUniqueOrThrow({ where: { id: productId } })).stock;
const read = (id: string) => db.order.findUniqueOrThrow({ where: { id } });

/** Une commande dont la page de paiement est ouverte. */
async function checkout(quantity = 2) {
  const order = await placeOrder({
    name: "Zoé Martin", phone: "+33639981200", email: "zoe@exemple.test", message: "", withFitting: false, payNow: true, items: [{ id: productId, quantity }],
  });
  await openCheckout(order.id);
  return { id: order.id, session: (await read(order.id)).stripeSessionId! };
}
async function paidOrder(quantity = 2) {
  const { id, session } = await checkout(quantity);
  await stripe.pay(session);
  await settleSession(session);
  return id;
}
const call = (type: string, object: unknown, secret = SECRET) => {
  const payload = JSON.stringify({ id: "evt_1", object: "event", type, data: { object } });
  return POST(new Request("http://localhost/api/stripe", {
    method: "POST", body: payload, headers: { "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload, secret }) },
  }));
};

beforeAll(async () => {
  stripe = await startFakeStripe();
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_essai");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("STRIPE_LOCAL_HOST", `localhost:${stripe.port}`);
  // Aucun mail pendant ces essais.
  for (const site of ["PROLUXE", "CENTRALE"]) vi.stubEnv(`${site}_SMTP_USER`, "");
});
afterAll(async () => {
  stripe.stop();
  await db.$disconnect();
});
beforeEach(async () => {
  stripe.refunds.length = 0;
  Object.assign(stripe.state, { refundStatus: "succeeded", down: false, empty: false, busy: false });
  await db.invoice.updateMany({ data: { creditedById: null } });
  await db.invoice.deleteMany();
  await db.invoiceCounter.deleteMany();
  await db.appointment.deleteMany();
  await db.order.deleteMany();
  await db.customer.deleteMany();
  await db.product.deleteMany();
  await db.category.deleteMany();
  const category = await db.category.create({ data: { name: "Pneus", slug: "pneus" } });
  productId = (await db.product.create({ data: { slug: "p", name: "Pneu", priceCents: 5990, stock: 5, published: true, categoryId: category.id } })).id;
  const issuer = { legalName: "Garage Test", legalForm: "SASU", capital: "1 000 €", siren: "732829320", rcs: "RCS Versailles", vatNumber: "FR44732829320", headOffice: "1 rue du Test, 78680 Épône", insurance: "Assureur Test, contrat 1", paymentTerms: "Paiement comptant" };
  await db.issuer.upsert({ where: { site: "CENTRALE" }, update: issuer, create: { site: "CENTRALE", ...issuer } });
});

describe("paiement", () => {
  it("tient le stock, encaisse le bon montant et passe à préparer", async () => {
    const { id, session } = await checkout();
    expect(await stock()).toBe(3);
    expect(stripe.sessions.get(session)!.amount_total).toBe(11980);
    expect(await settleSession(session)).toBeUndefined();
    expect((await read(id)).status).toBe("PAIEMENT");
    await stripe.pay(session);
    await settleSession(session);
    expect(await read(id)).toMatchObject({ status: "NOUVELLE", paidAt: expect.any(Date), termsVersion: expect.any(String) });
  });
  it("cinq messages du même paiement ne comptent qu'une fois", async () => {
    const { id, session } = await checkout();
    await stripe.pay(session);
    const answers = await Promise.all(Array.from({ length: 5 }, () => call("checkout.session.completed", { id: session })));
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
    expect((await read(id)).status).toBe("NOUVELLE");
    expect(await stock()).toBe(3);
  });
  it("un message mal signé ne change rien", async () => {
    const { id, session } = await checkout();
    await stripe.pay(session);
    expect((await call("checkout.session.completed", { id: session }, "whsec_faux")).status).toBe(400);
    expect((await read(id)).status).toBe("PAIEMENT");
  });
  it("une page expirée rend le stock une seule fois", async () => {
    const { id, session } = await checkout();
    stripe.sessions.get(session)!.status = "expired";
    await Promise.all([1, 2, 3].map(() => call("checkout.session.expired", { id: session })));
    expect((await read(id)).status).toBe("ANNULEE");
    expect(await stock()).toBe(5);
  });
  it("un montant qui ne correspond pas n'est jamais validé", async () => {
    const { id, session } = await checkout();
    await stripe.pay(session);
    stripe.sessions.get(session)!.amount_total = 100;
    await expect(settleSession(session)).rejects.toThrow(/Montant/);
    expect((await read(id)).status).toBe("PAIEMENT");
  });
  it("renoncer juste après avoir payé garde la commande payée", async () => {
    const { id, session } = await checkout();
    await stripe.pay(session);
    expect(await abandonCheckout(session)).toBe("paid");
    expect((await read(id)).status).toBe("NOUVELLE");
  });
  it("un message perdu se rattrape, et une page jamais ouverte se libère", async () => {
    const lost = await checkout(1);
    await stripe.pay(lost.session);
    const unopened = await placeOrder({ name: "A", phone: "+33639981201", email: "a@exemple.test", message: "", withFitting: false, payNow: true, items: [{ id: productId, quantity: 1 }] });
    await db.order.updateMany({ data: { createdAt: new Date(Date.now() - 3_600_000) } });
    await settleStalePayments();
    expect((await read(lost.id)).status).toBe("NOUVELLE");
    expect((await read(unopened.id)).status).toBe("ANNULEE");
    expect(await stock()).toBe(4);
  });
  it("le garage ne touche pas à une commande en cours de paiement", async () => {
    const { id } = await checkout();
    await expect(setOrderStatus(id, "PRETE")).rejects.toThrow(/payer/);
    await expect(createInvoiceFromOrder(id)).rejects.toThrow(/payer/);
  });
});

describe("remboursement", () => {
  it("rend l'argent et le stock une seule fois, même en double clic", async () => {
    const id = await paidOrder();
    await expect(setOrderStatus(id, "ANNULEE")).rejects.toThrow(/rembourser/);
    await Promise.allSettled([refundOrder(id), refundOrder(id)]);
    expect(await read(id)).toMatchObject({ status: "ANNULEE", refundedAt: expect.any(Date) });
    expect(await stock()).toBe(5);
    expect(stripe.refunds.filter(({ payment_intent }) => payment_intent.length > 0)).toHaveLength(1);
    await expect(setOrderStatus(id, "NOUVELLE")).rejects.toThrow(/remboursée/);
    await expect(refundOrder(id)).rejects.toThrow();
  });
  it("un refus de la banque remet la commande à rembourser, et un second essai passe", async () => {
    const id = await paidOrder();
    await refundOrder(id);
    const [refund] = stripe.refunds.slice(-1);
    refund.status = "failed";
    await call("refund.failed", refund);
    expect((await read(id)).refundedAt).toBeNull();
    await refundOrder(id);
    expect((await read(id)).refundedAt).not.toBeNull();
    expect(await stock()).toBe(5);
  });
  it("une commande facturée demande d'abord l'avoir", async () => {
    const id = await paidOrder();
    const invoice = await createInvoiceFromOrder(id);
    expect(invoice).toMatchObject({ paidAt: expect.any(Date), paidBy: "Carte bancaire, en ligne" });
    await expect(refundOrder(id)).rejects.toThrow(/avoir/);
    await creditInvoice(invoice.id);
    await refundOrder(id);
    expect((await read(id)).refundedAt).not.toBeNull();
  });
  it("rend une partie, puis le reste, sans jamais dépasser", async () => {
    const id = await paidOrder();
    await expect(refundOrder(id, 11981)).rejects.toThrow(/pas plus/);
    await Promise.allSettled([refundOrder(id, 5990), refundOrder(id, 5990)]);
    expect(await read(id)).toMatchObject({ refundedCents: 5990, refundedAt: null, status: "NOUVELLE" });
    expect(await stock()).toBe(3);
    await refundOrder(id);
    expect(await read(id)).toMatchObject({ refundedCents: 11980, refundedAt: expect.any(Date), status: "ANNULEE" });
    expect(await stock()).toBe(5);
  });
  it("une réponse perdue puis un second clic ne rendent pas deux fois la même somme", async () => {
    const id = await paidOrder();
    await refundOrder(id, 5000, 0);
    await expect(refundOrder(id, 5000, 0)).rejects.toThrow(/déjà rendus/);
    expect(await read(id)).toMatchObject({ refundedCents: 5000 });
    expect(stripe.refunds).toHaveLength(1);
  });
  it("remboursée chez Stripe avant que le paiement nous parvienne : rien ne part de l'atelier", async () => {
    const { id, session } = await checkout();
    await stripe.pay(session);
    const paymentId = (await new Stripe("sk_test_essai", { host: "localhost", port: stripe.port, protocol: "http" }).checkout.sessions.retrieve(session)).payment_intent as string;
    const refund = { id: "re_tot", object: "refund" as const, payment_intent: paymentId, amount: 11980, created: Math.floor(Date.now() / 1000), status: "succeeded" };
    stripe.refunds.push(refund);
    await call("refund.created", { ...refund });
    await settleSession(session);
    expect(await read(id)).toMatchObject({ refundedAt: expect.any(Date), status: "ANNULEE" });
    expect(await stock()).toBe(5);
  });
  it("un geste commercial ne cache pas la rétractation qui le suit", async () => {
    const id = await paidOrder();
    await refundOrder(id, 1000);
    const { number } = await read(id);
    const form = new FormData();
    for (const [key, value] of Object.entries({ name: "Zoé Martin", number: String(number), email: "zoe@exemple.test" })) form.set(key, value);
    expect((await withdraw({ status: "idle" }, form)).status).toBe("sent");
    expect(await db.order.count({ where: ORDER_TO_REFUND })).toBe(1);
    await expect(setOrderStatus(id, "PRETE", "NOUVELLE")).rejects.toThrow(/renoncer/);
    await refundOrder(id, 5990);
    expect(await db.order.count({ where: ORDER_TO_REFUND })).toBe(0);
    // Le reste de la commande se rend encore en ligne.
    expect((await withdraw({ status: "idle" }, form)).status).toBe("sent");
    expect((await read(id)).withdrawalText.match(/renonce/g)).toHaveLength(2);
  });
  it("premier essai encore en cours chez Stripe : le second garde la même clé", async () => {
    const id = await paidOrder();
    const { refundTry } = await read(id);
    stripe.state.busy = true;
    await expect(refundOrder(id, 5000, 0)).rejects.toThrow();
    expect((await read(id)).refundTry).toBe(refundTry);
  });
  it("refusé par la banque, même sans message : la rétractation et la somme sont de nouveau dues", async () => {
    const id = await paidOrder();
    await db.order.update({ where: { id }, data: { withdrawnAt: new Date(), withdrawalDue: true } });
    await refundOrder(id);
    expect(await read(id)).toMatchObject({ withdrawalDue: false, refundedAt: expect.any(Date) });
    stripe.refunds[0].status = "failed";
    await recheckRefunds();
    expect(await read(id)).toMatchObject({ withdrawalDue: true, refundedAt: null, refundedCents: 0, refundFailedAt: expect.any(Date) });
  });
  it("suit ce qui se fait dans le tableau de bord, même dans le désordre", async () => {
    const id = await paidOrder();
    const { stripePaymentId } = await read(id);
    const refund = { id: "re_main", object: "refund" as const, payment_intent: stripePaymentId!, amount: 11980, created: Math.floor(Date.now() / 1000), status: "succeeded" };
    stripe.refunds.push(refund);
    await call("refund.created", { ...refund });
    expect((await read(id)).refundedAt).not.toBeNull();
    refund.status = "failed";
    await call("refund.failed", { ...refund });
    // Le premier message revient en retard : il ne doit rien rejouer.
    await call("refund.created", { ...refund, status: "succeeded" });
    expect(await read(id)).toMatchObject({ refundedAt: null, refundedCents: 0, refundFailedAt: expect.any(Date) });
    expect(await db.order.count({ where: ORDER_TO_REFUND })).toBe(1);
  });
  it("un compte Stripe vide n'empêche pas de réessayer une fois renfloué", async () => {
    const id = await paidOrder();
    stripe.state.empty = true;
    await expect(refundOrder(id)).rejects.toThrow(/solde/);
    stripe.state.empty = false;
    await refundOrder(id);
    expect((await read(id)).refundedAt).not.toBeNull();
  });
  it("un montage ajouté à une commande payée reste à encaisser", async () => {
    const id = await paidOrder();
    const { customerId } = await read(id);
    const invoice = await createInvoice({
      site: "CENTRALE", orderId: id, appointmentId: "", customerId, buyerName: "Zoé", buyerAddress: "", buyerEmail: "", buyerSiren: "", vehicle: "", plate: "", vin: "",
      firstRegistration: "", paymentMethod: "", depositCents: 0, serviceDate: "2026-12-28",
      lines: [{ label: "Pneu", quantity: 2, unitCents: 5990 }, { label: "Montage", quantity: 1, unitCents: 5000 }],
    });
    expect(invoice).toMatchObject({ totalCents: 16980, depositCents: 11980, paidAt: null });
  });
  it("une fiche ne s'efface pas tant que l'argent peut revenir au client", async () => {
    const id = await paidOrder();
    const { customerId } = await read(id);
    await setOrderStatus(id, "RETIREE");
    expect((await deleteCustomer(customerId))?.ok).toBe(false);
    expect(await db.customer.count()).toBe(1);
  });
  it("Stripe en panne : rien n'est noté remboursé", async () => {
    const id = await paidOrder();
    stripe.state.down = true;
    await expect(refundOrder(id)).rejects.toThrow();
    expect(await read(id)).toMatchObject({ refundedAt: null, status: "NOUVELLE" });
    expect(await stock()).toBe(3);
  });
});

describe("rétractation", () => {
  const ask = async (id: string, more: Record<string, string> = {}) => {
    const { number } = await read(id);
    const form = new FormData();
    for (const [name, value] of Object.entries({ name: "Zoé Martin", number: String(number), email: "ZOE@exemple.test", message: "", ...more })) form.set(name, value);
    return withdraw({ status: "idle" }, form);
  };
  it("s'enregistre une fois, avec son contenu et son heure", async () => {
    const id = await paidOrder();
    const answers = await Promise.all([ask(id), ask(id)]);
    expect(answers.filter(({ status }) => status === "sent")).toHaveLength(1);
    expect(await read(id)).toMatchObject({ withdrawnAt: expect.any(Date), withdrawalText: expect.stringContaining("Zoé Martin renonce") });
    await expect(createInvoiceFromOrder(id)).rejects.toThrow(/rembourser/);
  });
  it("répond la même chose à un mauvais e-mail, un numéro inconnu et un délai passé", async () => {
    const id = await paidOrder();
    const wrong = await ask(id, { email: "autre@exemple.test" });
    const unknown = await ask(id, { number: "99999999" });
    await db.order.update({ where: { id }, data: { status: "RETIREE", pickedUpAt: new Date(Date.now() - 20 * 86_400_000) } });
    const late = await ask(id);
    expect(wrong).toEqual(unknown);
    expect(late).toEqual(unknown);
    expect(wrong.status).toBe("error");
  });
  it("le client ne peut pas annuler seul une commande payée", async () => {
    const id = await paidOrder();
    const { token } = await read(id);
    expect((await cancelOrder(token)).ok).toBe(false);
    expect(await read(id)).toMatchObject({ status: "NOUVELLE", paidAt: expect.any(Date) });
  });
});
