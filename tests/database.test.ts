import { createServer } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { importProducts, previewProducts } from "@/lib/import-products";
import { createInvoice, createInvoiceFromOrder, creditInvoice, invoicePdf, sendInvoice } from "@/lib/invoices";
import { placeOrder, setOrderStatus } from "@/lib/orders";
import { createFromSupplier, SEPARATE } from "@/lib/suppliers";
import { consume, networkOf } from "@/lib/rate-limit";

const ORDER = { name: "Test", phone: "+33600000000", email: "client@exemple.test", message: "", withFitting: false, payNow: false };
const INVOICE = {
  site: "PROLUXE" as const, orderId: "", appointmentId: "", customerId: "", buyerName: "Zoé Müller", buyerAddress: "1 rue de l'Église, 78680 Épône",
  buyerEmail: "client@exemple.test", buyerSiren: "", vehicle: "Clio", plate: "AA-001-AA", vin: "", firstRegistration: "", paymentMethod: "" as const, depositCents: 0, serviceDate: "2026-12-26",
  lines: [{ label: "Pare-brise", quantity: 1, unitCents: 30000 }],
};
let productId = "";
const stock = async () => (await db.product.findUniqueOrThrow({ where: { id: productId } })).stock;
const order = (quantity: number) => placeOrder({ ...ORDER, items: [{ id: productId, quantity }] } as Parameters<typeof placeOrder>[0]);
const settled = async (jobs: Promise<unknown>[]) => (await Promise.allSettled(jobs)).filter((r) => r.status === "fulfilled").length;

beforeEach(async () => {
  await db.invoice.updateMany({ data: { creditedById: null } });
  await db.invoice.deleteMany();
  await db.invoiceCounter.deleteMany();
  await db.order.deleteMany();
  await db.customer.deleteMany();
  await db.product.deleteMany();
  await db.category.deleteMany();
  await db.requestLimit.deleteMany();
  const category = await db.category.create({ data: { name: "Pneus", slug: "pneus" } });
  productId = (await db.product.create({
    data: { slug: "p", name: "Pneu", priceCents: 5000, stock: 5, published: true, categoryId: category.id },
  })).id;
  for (const site of ["PROLUXE", "CENTRALE"] as const) {
    const issuer = {
      legalName: "Garage Test", legalForm: "SASU", capital: "1 000 €", siren: "732829320", rcs: "RCS Versailles",
      vatNumber: "FR44732829320", vatExempt: false, headOffice: "1 rue du Test, 78680 Épône", insurance: "Assureur Test, contrat 1",
      paymentTerms: "Paiement comptant",
    };
    await db.issuer.upsert({ where: { site }, update: issuer, create: { site, ...issuer } });
  }
});
afterAll(() => db.$disconnect());

describe("stock", () => {
  it("vingt clients sur cinq pneus : cinq servis", async () => {
    expect(await settled(Array.from({ length: 20 }, () => order(1)))).toBe(5);
    expect(await stock()).toBe(0);
  });
  it("un même article cité deux fois compte double", async () => {
    await expect(placeOrder({ ...ORDER, items: [{ id: productId, quantity: 3 }, { id: productId, quantity: 3 }] } as Parameters<typeof placeOrder>[0])).rejects.toThrow(/stock/);
    expect(await stock()).toBe(5);
  });
  it("annuler rend le stock une seule fois, restaurer le reprend", async () => {
    const { id } = await order(4);
    await Promise.all([setOrderStatus(id, "ANNULEE"), setOrderStatus(id, "ANNULEE")]);
    expect(await stock()).toBe(5);
    await setOrderStatus(id, "NOUVELLE");
    expect(await stock()).toBe(1);
    await setOrderStatus(id, "ANNULEE");
    await order(3);
    await expect(setOrderStatus(id, "NOUVELLE")).rejects.toThrow(/stock/);
    expect(await stock()).toBe(2);
  });
});

describe("réservation", () => {
  it("fige la marque et la taille du pneu, jusque sur la facture", async () => {
    await db.product.update({
      where: { id: productId },
      data: { name: "Pneu quatre saisons", brand: "Marque", width: 195, height: 65, diameter: 15, loadSpeed: "91H" },
    });
    const { id } = await order(1);
    const label = "Marque Pneu quatre saisons 195/65 R15 91H";
    expect((await db.orderItem.findFirstOrThrow()).name).toBe(label);
    expect((await createInvoiceFromOrder(id)).lines).toMatchObject([{ label }]);
  });
  it("deux premières demandes du même numéro au même instant passent toutes les deux", async () => {
    const { categoryId } = await db.product.findUniqueOrThrow({ where: { id: productId } });
    const ids = [productId];
    for (let index = 0; index < 3; index++) {
      ids.push((await db.product.create({ data: { slug: `q${index}`, name: "Jante", priceCents: 1, stock: 50, published: true, categoryId } })).id);
    }
    await db.product.update({ where: { id: productId }, data: { stock: 50 } });
    for (let round = 0; round < 8; round++) {
      const phone = `+3363998200${round}`;
      expect(await settled(ids.map((id) => placeOrder({ ...ORDER, phone, items: [{ id, quantity: 1 }] })))).toBe(4);
    }
  });
});

describe("statut d'une commande", () => {
  it("refuse d'écraser un statut changé ailleurs", async () => {
    const { id } = await order(1);
    await setOrderStatus(id, "PRETE", "NOUVELLE");
    await expect(setOrderStatus(id, "ANNULEE", "NOUVELLE")).rejects.toThrow(/changé/);
    await setOrderStatus(id, "PRETE", "NOUVELLE"); // Même envoi reçu deux fois.
    expect((await db.order.findUniqueOrThrow({ where: { id } })).status).toBe("PRETE");
    expect(await stock()).toBe(4);
  });
  it("n'annule pas une vente facturée sans avoir", async () => {
    const { id } = await order(2);
    const invoice = await createInvoiceFromOrder(id);
    await expect(setOrderStatus(id, "ANNULEE")).rejects.toThrow(/avoir/);
    expect(await stock()).toBe(3);
    await creditInvoice(invoice.id);
    await setOrderStatus(id, "ANNULEE");
    expect(await stock()).toBe(5);
    await expect(createInvoiceFromOrder(id)).rejects.toThrow(/annulée/);
  });
  it("facturer et annuler au même instant : un seul gagne", async () => {
    for (let round = 0; round < 8; round++) {
      const { id } = await order(1);
      await Promise.allSettled([createInvoiceFromOrder(id), setOrderStatus(id, "ANNULEE")]);
      const cancelled = (await db.order.findUniqueOrThrow({ where: { id } })).status === "ANNULEE";
      expect(await db.invoice.count({ where: { orderId: id } })).toBe(cancelled ? 0 : 1);
      if (!cancelled) await db.product.update({ where: { id: productId }, data: { stock: { increment: 1 } } });
    }
  });
  it("garde le nouvel e-mail d'un client connu, et facture à celui-là", async () => {
    await order(1);
    const second = await placeOrder({
      ...ORDER, email: "nouveau@exemple.test", items: [{ id: productId, quantity: 1 }],
    } as Parameters<typeof placeOrder>[0]);
    expect(second.contactEmail).toBe("nouveau@exemple.test");
    expect((await db.customer.findFirstOrThrow()).email).toBe(ORDER.email);
    expect((await createInvoiceFromOrder(second.id)).buyerEmail).toBe("nouveau@exemple.test");
  });
});

describe("import d'une liste", () => {
  const known = () =>
    db.product.update({
      where: { id: productId },
      data: { reference: "R1", description: "Texte", brand: "Marque", beforeCents: 6000, condition: "OCCASION", width: 205, published: false },
    });
  it("une liste de prix ne touche à rien d'autre", async () => {
    await known();
    const csv = "Nom;Référence;Rayon;Prix\nPneu;R1;Pneus;55";
    const { seen, stockChanges } = await previewProducts(csv);
    expect(stockChanges).toEqual([]);
    expect(await importProducts(csv, seen)).toEqual({ total: 1, updated: 1, skipped: 0 });
    expect(await db.product.findUniqueOrThrow({ where: { id: productId } })).toMatchObject({
      priceCents: 5500, stock: 5, description: "Texte", brand: "Marque", beforeCents: 6000, condition: "OCCASION", width: 205, published: false,
    });
    await importProducts("Nom;Référence;Rayon;Prix\nPneu;R1;Pneus;70", {});
    expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).beforeCents).toBeNull();
  });
  it("annonce les stocks remplacés, et refuse tout si l'un a bougé depuis", async () => {
    await db.product.update({ where: { id: productId }, data: { reference: "R1" } });
    const csv = "Nom;Référence;Rayon;Prix;Stock\nNeuf;R0;Jantes;10;1\nPneu;R1;Pneus;55;8";
    const old = await previewProducts(csv);
    expect(old.stockChanges).toEqual([{ reference: "R1", name: "Pneu", from: 5, to: 8, shelved: false }]);
    await order(1);
    await expect(importProducts(csv, old.seen)).rejects.toThrow();
    expect(await stock()).toBe(4);
    expect(await db.product.count()).toBe(1);
    expect(await db.category.count()).toBe(1);
    await importProducts(csv, (await previewProducts(csv)).seen);
    expect(await stock()).toBe(8);
    expect(await db.product.count()).toBe(2);
  });
});

describe("pièce d'un fournisseur", () => {
  const item = { externalId: "1", name: "Disque", brand: "Bosch", reference: "D1", description: "", category: "", imageUrl: "", priceCents: 1000, priceIsNet: false, inStock: true };
  it("ne rattache pas une autre marque de même référence sans demander", async () => {
    await db.product.update({ where: { id: productId }, data: { reference: "D1", brand: "Valeo" } });
    expect(await createFromSupplier(item, 30)).toMatchObject({ taken: { id: productId } });
    expect(await db.product.count()).toBe(1);
    expect(await createFromSupplier(item, 30, productId)).toEqual({ id: productId });
    const apart = await createFromSupplier(item, 30, SEPARATE);
    if (!("id" in apart)) throw new Error("Fiche attendue");
    expect(await db.product.findUniqueOrThrow({ where: { id: apart.id } })).toMatchObject({ reference: null, priceCents: 1300, published: false });
    expect(await createFromSupplier({ ...item, brand: "VALEO" }, 30)).toEqual({ id: productId });
  });
  it("ajoute la TVA à un prix fournisseur hors taxe", async () => {
    const made = await createFromSupplier({ ...item, priceIsNet: true }, 30);
    if (!("id" in made)) throw new Error("Fiche attendue");
    expect((await db.product.findUniqueOrThrow({ where: { id: made.id } })).priceCents).toBe(1560);
  });
});

describe("limiteur", () => {
  it("cinquante envois simultanés : dix passent", async () => {
    const answers = await Promise.all(Array.from({ length: 50 }, () => consume("test", 10, 60)));
    expect(answers.filter(Boolean)).toHaveLength(10);
  });
  it("repart après la fenêtre", async () => {
    await consume("court", 1, 1);
    expect(await consume("court", 1, 1)).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(await consume("court", 1, 1)).toBe(true);
  });
  it("compte un réseau IPv6, pas une adresse", () => {
    expect(networkOf("2001:db8:1:2::1")).toBe(networkOf("2001:db8:1:2:ffff::9"));
    expect(networkOf("2001:db8:1:3::1")).not.toBe(networkOf("2001:db8:1:2::1"));
    expect(networkOf("::ffff:1.2.3.4")).toBe("1.2.3.4");
  });
});

describe("factures", () => {
  it("numérote sans trou ni doublon, un garage à la fois", async () => {
    const made = await Promise.all(Array.from({ length: 12 }, () => createInvoice(INVOICE)));
    const numbers = made.map(({ number }) => Number(number.slice(-4))).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 12 }, (_, index) => index + 1));
    expect((await createInvoice({ ...INVOICE, site: "CENTRALE" })).number).toMatch(/^C-\d{4}-0001$/);
  });
  it("double clic sur une commande : une seule facture, et l'avoir libère la vente", async () => {
    const { id } = await order(2);
    expect(await settled([createInvoiceFromOrder(id), createInvoiceFromOrder(id), createInvoiceFromOrder(id)])).toBe(1);
    const invoice = await db.invoice.findFirstOrThrow({ where: { orderId: id } });
    expect(invoice).toMatchObject({ totalCents: 10000, netCents: 8333, vatCents: 1667 });
    expect(await settled([creditInvoice(invoice.id), creditInvoice(invoice.id)])).toBe(1);
    const credit = await db.invoice.findFirstOrThrow({ where: { kind: "AVOIR" } });
    expect(credit).toMatchObject({ totalCents: -10000, netCents: -8333, vatCents: -1667 });
    await expect(creditInvoice(credit.id)).rejects.toThrow();
    expect((await createInvoiceFromOrder(id)).number).toMatch(/-0003$/);
  });
  it("même formulaire envoyé plusieurs fois : une seule facture", async () => {
    const id = crypto.randomUUID();
    const made = await Promise.all([1, 2, 3].map(() => createInvoice({ ...INVOICE, id })));
    expect(new Set(made.map(({ number }) => number)).size).toBe(1);
    expect(await db.invoice.count()).toBe(1);
    await expect(createInvoice({ ...INVOICE, id, buyerName: "Autre" })).rejects.toThrow(/déjà créée/);
    expect((await createInvoice(INVOICE)).number).toMatch(/-0002$/);
  });
  it("dit quoi compléter quand l'identité du garage est incomplète", async () => {
    await db.issuer.update({ where: { site: "PROLUXE" }, data: { vatNumber: "" } });
    await expect(createInvoice(INVOICE)).rejects.toThrow(/réglages/);
  });
  it("refuse un total nul sans consommer de numéro", async () => {
    await expect(createInvoice({ ...INVOICE, lines: [{ label: "x", quantity: 1, unitCents: 0 }] })).rejects.toThrow(/total/i);
    expect((await createInvoice(INVOICE)).number).toMatch(/-0001$/);
  });
  it("déduit l'acompte du net à payer sans toucher au total, et refuse un acompte trop grand", async () => {
    const invoice = await createInvoice({ ...INVOICE, depositCents: 10000 });
    expect(invoice).toMatchObject({ totalCents: 30000, depositCents: 10000 });
    expect(await creditInvoice(invoice.id)).toMatchObject({ totalCents: -30000, depositCents: 0 });
    await expect(createInvoice({ ...INVOICE, depositCents: 30001 })).rejects.toThrow(/acompte/);
  });
  it("porte le code du client et la référence de la pièce", async () => {
    const { id } = await order(1);
    await db.product.update({ where: { id: productId }, data: { reference: "REF-9" } });
    const invoice = await createInvoiceFromOrder(id);
    expect(invoice.buyerCode).toMatch(/^CL\d{5}$/);
    expect(invoice.lines).toMatchObject([{ code: "REF-9" }]);
  });
  it("garde les factures quand le client est effacé, avec le même PDF", async () => {
    const customer = await db.customer.create({ data: { name: "A", phone: "+33611111111" } });
    const invoice = await createInvoice({ ...INVOICE, customerId: customer.id });
    const first = await invoicePdf(invoice);
    expect(Buffer.from(first.slice(0, 5)).toString()).toBe("%PDF-");
    await db.customer.delete({ where: { id: customer.id } });
    await db.issuer.update({ where: { site: "PROLUXE" }, data: { legalName: "Autre nom" } });
    const kept = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(kept.customerId).toBeNull();
    expect(Buffer.from(await invoicePdf(kept)).equals(Buffer.from(first))).toBe(true);
  });
});

/** Faux serveur mail : rien ne sort de la machine. */
describe("envoi par mail", () => {
  const mails: string[] = [];
  const server = createServer((socket) => {
    let body: string | null = null;
    let buffer = "";
    socket.write("220 test\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("latin1");
      for (let end = buffer.indexOf("\r\n"); end >= 0; end = buffer.indexOf("\r\n")) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (body !== null) {
          if (line === ".") {
            mails.push(body);
            body = null;
            socket.write("250 ok\r\n");
          } else body += `${line}\n`;
        } else if (/^EHLO/i.test(line)) socket.write("250-test\r\n250 AUTH PLAIN\r\n");
        else if (/^AUTH/i.test(line)) socket.write("235 ok\r\n");
        else if (/^RCPT.*refuse@/i.test(line)) socket.write("550 non\r\n");
        else if (/^DATA/i.test(line)) {
          body = "";
          socket.write("354 go\r\n");
        } else if (/^QUIT/i.test(line)) socket.end("221 bye\r\n");
        else socket.write("250 ok\r\n");
      }
    });
    socket.on("error", () => {});
  });
  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Port introuvable");
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = String(address.port);
    process.env.PROLUXE_SMTP_USER = "garage@exemple.test";
    process.env.PROLUXE_SMTP_PASSWORD = "essai";
    delete process.env.CENTRALE_SMTP_USER;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it("part au client avec le PDF joint", async () => {
    const { id, number } = await createInvoice(INVOICE);
    expect(await sendInvoice(id)).toMatchObject({ ok: true });
    expect(mails).toHaveLength(1);
    expect(mails[0]).toContain("To: client@exemple.test");
    expect(mails[0]).toContain(`facture-${number}.pdf`);
    expect(mails[0]).toContain("JVBERi"); // « %PDF- » en base64.
    expect((await db.invoice.findUniqueOrThrow({ where: { id } })).sentAt).not.toBeNull();
  });
  it("deux envois au même instant : un seul mail", async () => {
    mails.length = 0;
    const { id } = await createInvoice(INVOICE);
    const results = await Promise.all([sendInvoice(id), sendInvoice(id)]);
    expect(mails).toHaveLength(1);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
  });
  it("dit clairement quand ça ne part pas", async () => {
    const refused = await createInvoice({ ...INVOICE, buyerEmail: "refuse@exemple.test" });
    expect((await sendInvoice(refused.id)).ok).toBe(false);
    expect((await db.invoice.findUniqueOrThrow({ where: { id: refused.id } })).sentAt).toBeNull();
    const without = await createInvoice({ ...INVOICE, buyerEmail: "" });
    expect((await sendInvoice(without.id)).ok).toBe(false);
    const unlinked = await createInvoice({ ...INVOICE, site: "CENTRALE" });
    expect((await sendInvoice(unlinked.id)).message).toMatch(/pas encore reliée/);
  });
});
