import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import Stripe from "stripe";

type Session = { id: string; status: "open" | "complete" | "expired"; payment_status: "unpaid" | "paid"; amount_total: number; payment_intent: string | null; metadata: { orderId: string }; url: string; success: string; cancel: string; refused: string[] };

const read = async (request: IncomingMessage) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  return new URLSearchParams(body);
};

/** Ce que Stripe accepte de cette page de paiement ; le reste est refusé comme il le ferait. */
const KNOWN = /^(mode|allowed_payment_method_types\[\d+\]|locale|customer_email|client_reference_id|expires_at|success_url|cancel_url|metadata\[\w+\]|payment_intent_data\[description\]|payment_intent_data\[metadata\]\[\w+\]|line_items\[\d+\]\[(quantity|price_data)\](\[(currency|unit_amount|product_data)\](\[name\])?)?)$/;

/** Un Stripe de poche pour les essais : sessions, expiration, remboursements et message signé. */
export async function startFakeStripe({ port = 0, webhook }: { port?: number; webhook?: { url: string; secret: string } } = {}) {
  const sessions = new Map<string, Session>();
  const replies = new Map<string, unknown>();
  const refunds: { id: string; object: "refund"; payment_intent: string; amount: number; created: number; status: string }[] = [];
  const state = { refundStatus: "succeeded", down: false, empty: false, busy: false };

  const tell = async (type: string, object: unknown) => {
    if (!webhook) return;
    const payload = JSON.stringify({ id: `evt_${randomUUID()}`, object: "event", type, data: { object } });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: webhook.secret });
    await fetch(webhook.url, { method: "POST", body: payload, headers: { "stripe-signature": signature } });
  };
  const pay = async (id: string) => {
    const session = sessions.get(id)!;
    if (session.status !== "open") return;
    Object.assign(session, { status: "complete", payment_status: "paid", payment_intent: `pi_${id.slice(3)}` });
    await tell("checkout.session.completed", { id });
  };

  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url!, "http://localhost");
    const send = (code: number, body: unknown) => response.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(body));
    const refuse = (message: string, code = 400) => send(code, { error: { type: "invalid_request_error", message } });
    const form = await read(request);
    const [, version, kind, ...rest] = pathname.split("/");

    if (version === "page") {
      const session = sessions.get(kind);
      if (!session) return response.writeHead(404).end();
      if (rest[0] === "payer") {
        await pay(kind);
        return response.writeHead(303, { Location: session.success }).end();
      }
      return response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end(`<h1>Faux Stripe</h1><p>${session.amount_total / 100} €</p><a id="payer" href="/page/${kind}/payer">Payer</a> <a id="retour" href="${session.cancel}">Retour</a>`);
    }
    if (state.down) return refuse("en panne", 400);
    const key = request.headers["idempotency-key"] as string | undefined;
    if (key && replies.has(key)) return send(200, replies.get(key));

    if (kind === "checkout" && rest[0] === "sessions" && request.method === "POST") {
      const [, id, action] = rest;
      if (action === "expire") {
        const session = sessions.get(id);
        if (session?.status !== "open") return refuse("Only Checkout Sessions with a status in [\"open\"] can be expired.");
        session.status = "expired";
        return send(200, session);
      }
      const unknown = [...form.keys()].filter((name) => !KNOWN.test(name));
      if (unknown.length) return refuse(`Received unknown parameter: ${unknown}`);
      if (Number(form.get("expires_at")) < Date.now() / 1000 + 30 * 60) return refuse("The `expires_at` timestamp must be at least 30 minutes from now.");
      let total = 0;
      for (let line = 0; form.has(`line_items[${line}][quantity]`); line++) {
        total += Number(form.get(`line_items[${line}][quantity]`)) * Number(form.get(`line_items[${line}][price_data][unit_amount]`));
      }
      const session = `cs_${randomUUID().replaceAll("-", "")}`;
      const { port: open } = server.address() as { port: number };
      sessions.set(session, {
        id: session, status: "open", payment_status: "unpaid", amount_total: total, payment_intent: null, refused: [],
        metadata: { orderId: form.get("metadata[orderId]")! }, url: `http://localhost:${open}/page/${session}`,
        success: form.get("success_url")!, cancel: form.get("cancel_url")!,
      });
      if (key) replies.set(key, sessions.get(session));
      return send(200, sessions.get(session));
    }
    if (kind === "checkout" && rest[0] === "sessions") {
      const session = sessions.get(rest[1]);
      return session ? send(200, session) : refuse("No such checkout.session", 404);
    }
    if (kind === "refunds" && request.method === "GET") {
      const wanted = new URL(request.url!, "http://localhost").searchParams.get("payment_intent");
      return send(200, { object: "list", has_more: false, data: refunds.filter(({ payment_intent }) => payment_intent === wanted) });
    }
    if (kind === "refunds" && request.method === "POST") {
      const session = [...sessions.values()].find(({ payment_intent }) => payment_intent === form.get("payment_intent"));
      if (!session?.payment_intent) return refuse("No such payment_intent");
      const given = refunds.filter((refund) => refund.payment_intent === session.payment_intent && refund.status !== "failed").reduce((sum, { amount }) => sum + amount, 0);
      const amount = Number(form.get("amount") ?? session.amount_total - given);
      if (state.busy) return send(409, { error: { type: "invalid_request_error", code: "idempotency_key_in_use", message: "Une demande est en cours." } });
      if (state.empty) return refuse("Insufficient funds in your Stripe account.");
      if (amount < 1 || amount > session.amount_total - given) return refuse("Refund amount is greater than unrefunded amount on charge.");
      const refund = { id: `re_${randomUUID()}`, object: "refund" as const, payment_intent: session.payment_intent, amount, created: Math.floor(Date.now() / 1000), status: state.refundStatus };
      refunds.push(refund);
      if (key) replies.set(key, refund);
      return send(200, refund);
    }
    return refuse(`Inconnu : ${request.method} ${pathname}`, 404);
  });
  await new Promise<void>((done) => server.listen(port, done));
  return { port: (server.address() as { port: number }).port, sessions, refunds, state, pay, stop: () => server.close() };
}
