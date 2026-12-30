import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ requireAdmin: async () => ({ id: "atelier" }) }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("next/server", () => ({ after: (job: () => unknown) => void job() }));
vi.mock("@/lib/suppliers/safe-fetch", async (original) => ({ ...(await original<object>()), safeFetch: vi.fn() }));

import { createAppointment, deleteCustomer, saveProduct, updateAppointment } from "@/app/actions/admin";
import { billAppointment, handInvoice } from "@/app/actions/admin-invoices";
import { moveAppointment } from "@/app/actions/admin-shop";
import { moveCar } from "@/app/actions/admin-workshop";
import { shiftSlot } from "@/lib/admin/calendar";
import { customersOf, INVOICE_TO_GIVE } from "@/lib/admin/list";
import { readPriceBook } from "@/lib/admin/price-book";
import { monthlyRevenue } from "@/lib/admin/revenue";
import { searchAdmin } from "@/lib/admin/search";
import { readWorkshop } from "@/lib/admin/workshop";
import { db } from "@/lib/db";
import { createInvoice, creditInvoice } from "@/lib/invoices";
import { placeOrder } from "@/lib/orders";
import { fromParisInput, parisBounds, toParisInput } from "@/lib/paris-time";
import { vatNumberOf } from "@/lib/siren";
import { syncSupplier } from "@/lib/suppliers";
import { safeFetch, SupplierError } from "@/lib/suppliers/safe-fetch";

let customerId = "";
const confirmed = { status: "CONFIRME" as const, at: "2026-12-28T10:00", durationMin: 60 };
const waiting = { status: "NOUVEAU" as const, at: null, durationMin: 60 };
const book = (data: object = {}) =>
  db.appointment.create({
    data: {
      customerId, site: "PROLUXE", service: "Pare-brise", vehicle: "Clio", plate: "AB-123-CD", durationMin: 60,
      status: "CONFIRME", scheduledAt: fromParisInput(confirmed.at), ...data,
    },
  });
const bill = (appointmentId: string, id: string = crypto.randomUUID(), price = "300") => {
  const form = new FormData();
  for (const [name, value] of Object.entries({ id, appointmentId, label: "Pare-brise", quantity: "1", price, buyerEmail: "" })) form.append(name, value);
  return billAppointment(form);
};
const save = (a: { id: string; status: string; updatedAt: Date }, more: Record<string, string> = {}) => {
  const form = new FormData();
  const values = {
    id: a.id, seenStatus: a.status, seenAt: a.updatedAt.toISOString(), scheduledAt: confirmed.at, durationMin: "60",
    vehicle: "Clio", plate: "ab123cd", adminNote: "", ...more,
  };
  for (const [name, value] of Object.entries(values)) form.append(name, value);
  return updateAppointment(form);
};
const product = async (data: object = {}) => {
  const category = await db.category.upsert({ where: { slug: "pneus" }, update: {}, create: { name: "Pneus", slug: "pneus" } });
  return db.product.create({
    data: { slug: crypto.randomUUID(), name: "Pneu", priceCents: 5000, stock: 5, published: true, categoryId: category.id, ...data },
  });
};

beforeEach(async () => {
  await db.invoice.updateMany({ data: { creditedById: null } });
  await db.invoice.deleteMany();
  await db.invoiceCounter.deleteMany();
  await db.customer.deleteMany();
  await db.product.deleteMany();
  await db.supplier.deleteMany();
  for (const site of ["PROLUXE", "CENTRALE"] as const) {
    const issuer = { legalName: "Garage Test", legalForm: "SASU", siren: "732829320", vatNumber: vatNumberOf("732829320"), headOffice: "1 rue du Test, 78680 Épône" };
    await db.issuer.upsert({ where: { site }, update: {}, create: { site, ...issuer } });
  }
  customerId = (await db.customer.create({ data: { name: "Zoé Müller", phone: "+33639981234" } })).id;
});
afterAll(() => db.$disconnect());

describe("agenda", () => {
  it("déplace, refuse un écran périmé, et revient en arrière", async () => {
    const { id } = await book();
    const next = { ...confirmed, at: "2026-12-30T14:15", durationMin: 90 };
    expect((await moveAppointment({ id, seen: confirmed, next })).ok).toBe(true);
    expect((await moveAppointment({ id, seen: confirmed, next: { ...confirmed, at: "2026-12-31T09:00" } })).ok).toBe(false);
    expect(await db.appointment.findUnique({ where: { id } })).toMatchObject({ scheduledAt: fromParisInput(next.at), durationMin: 90 });
    expect((await moveAppointment({ id, seen: next, next: confirmed })).ok).toBe(true);
  });
  it("une demande posée devient confirmée, et redevient une demande", async () => {
    const { id } = await book({ status: "NOUVEAU", scheduledAt: null });
    expect((await moveAppointment({ id, seen: waiting, next: confirmed })).ok).toBe(true);
    expect((await moveAppointment({ id, seen: confirmed, next: waiting })).ok).toBe(true);
    expect(await db.appointment.findUnique({ where: { id } })).toMatchObject({ status: "NOUVEAU", scheduledAt: null });
  });
  it("ne touche pas une voiture terminée, ni un confirmé sans date", async () => {
    const { id } = await book({ status: "TERMINE" });
    expect((await moveAppointment({ id, seen: confirmed, next: { ...confirmed, durationMin: 30 } })).ok).toBe(false);
    const other = await book();
    expect((await moveAppointment({ id: other.id, seen: confirmed, next: { ...confirmed, at: null } })).ok).toBe(false);
  });
  it("décale au clavier sans déborder sur le lendemain", () => {
    expect(shiftSlot("2026-12-31T10:00", 1, 15)).toBe("2027-01-01T10:15");
    expect(shiftSlot("2026-12-31T23:45", 0, 15)).toBe("2026-12-31T23:45");
    expect(shiftSlot("2026-12-31T00:00", 0, -15)).toBe("2026-12-31T00:00");
  });
});

describe("fiche d'une voiture", () => {
  it("n'écrase pas un déplacement fait entre-temps, et range la plaque", async () => {
    const seen = await book();
    const next = { ...confirmed, at: "2026-12-30T14:15" };
    await moveAppointment({ id: seen.id, seen: confirmed, next });
    expect((await save(seen, { adminNote: "Rappeler" })).ok).toBe(false);
    const current = await db.appointment.findUniqueOrThrow({ where: { id: seen.id } });
    expect(current).toMatchObject({ scheduledAt: fromParisInput(next.at), adminNote: "" });
    expect((await save(current)).ok).toBe(true);
    expect((await db.appointment.findUniqueOrThrow({ where: { id: seen.id } })).plate).toBe("AB-123-CD");
  });
  it("ne s'annule ni ne se rouvre tant que sa facture est active", async () => {
    const { id } = await book();
    await bill(id);
    const current = () => db.appointment.findUniqueOrThrow({ where: { id } });
    for (const status of ["ANNULE", "NOUVEAU"]) {
      expect(await save(await current(), { status })).toMatchObject({ ok: false, message: expect.stringContaining("avoir") });
    }
    await creditInvoice((await db.invoice.findFirstOrThrow()).id);
    expect((await save(await current(), { status: "ANNULE" })).ok).toBe(true);
  });
  it("facturer et annuler au même instant : un seul gagne", async () => {
    for (let round = 0; round < 8; round++) {
      const seen = await book();
      await Promise.all([bill(seen.id), save(seen, { status: "ANNULE" })]);
      const cancelled = (await db.appointment.findUniqueOrThrow({ where: { id: seen.id } })).status === "ANNULE";
      expect(await db.invoice.count({ where: { appointmentId: seen.id } })).toBe(cancelled ? 0 : 1);
    }
  });
});

describe("une voiture de A à Z", () => {
  const stage = async (id: string) => (await readWorkshop(undefined, parisBounds())).find((car) => car.id === id)?.stage;
  const add = async (more: Record<string, string> = {}) => {
    const form = new FormData();
    const values = {
      site: "PROLUXE", service: "Pare-brise", name: "Léa Test", phone: "0639981299", email: "lea@exemple.test", vehicle: "Clio", plate: "cd456ef",
      scheduledAt: toParisInput(new Date()), durationMin: "90", adminNote: "", ...more,
    };
    for (const [name, value] of Object.entries(values)) form.append(name, value);
    return createAppointment(form);
  };
  it("ajoutée, commencée, terminée, facturée, remise, rendue", async () => {
    expect(await add()).toMatchObject({ goTo: "/admin/jour" });
    const { id, customer } = await db.appointment.findFirstOrThrow({ include: { customer: true } });
    expect(customer.email).toBe("lea@exemple.test");
    expect(await stage(id)).toBe("wait");
    for (const [move, next] of [["start", "work"], ["finish", "bill"], ["unfinish", "work"], ["finish", "bill"]] as const) {
      expect((await moveCar(id, move)).ok).toBe(true);
      expect(await stage(id)).toBe(next);
    }
    await bill(id);
    expect(await stage(id)).toBe("send");
    await handInvoice((await db.invoice.findFirstOrThrow()).id);
    expect(await stage(id)).toBe("return");
    expect((await moveCar(id, "giveBack")).ok).toBe(true);
    expect(await stage(id)).toBeUndefined();
    expect((await moveCar(id, "ungiveBack")).ok).toBe(true);
    expect(await stage(id)).toBe("return");
  });
  it("déjà là : le travail commence à l'ajout, même sans heure tapée", async () => {
    await add({ start: "oui", scheduledAt: "" });
    expect(await db.appointment.findFirstOrThrow()).toMatchObject({ status: "CONFIRME", startedAt: expect.any(Date), durationMin: 90 });
  });
  it("complète une fiche sans e-mail, n'écrase jamais celui qui existe", async () => {
    await add({ email: "" });
    await add({ email: "un@exemple.test" });
    await add({ email: "deux@exemple.test" });
    expect((await db.customer.findUniqueOrThrow({ where: { phone: "+33639981299" } })).email).toBe("un@exemple.test");
  });
  it("un double clic n'avance qu'une fois, une facturée ne se reprend pas", async () => {
    const { id } = await book({ scheduledAt: new Date() });
    const twice = await Promise.all([moveCar(id, "finish"), moveCar(id, "finish")]);
    expect(twice.filter(({ ok }) => ok)).toHaveLength(1);
    await bill(id);
    expect((await moveCar(id, "unfinish")).ok).toBe(false);
    expect((await moveCar(id, "constructor" as never)).ok).toBe(false);
  });
  it("reprendre et facturer au même instant : un seul gagne", async () => {
    for (let round = 0; round < 8; round++) {
      const { id } = await book({ status: "TERMINE", scheduledAt: new Date() });
      await Promise.all([bill(id), moveCar(id, "unfinish")]);
      const { status, _count } = await db.appointment.findUniqueOrThrow({ where: { id }, include: { _count: { select: { invoices: true } } } });
      expect([status, _count.invoices]).toEqual(["TERMINE", 1]);
    }
  });
  it("reportée à plus tard, elle n'est plus en cours", async () => {
    const { id } = await book({ scheduledAt: new Date(), startedAt: new Date() });
    const later = toParisInput(new Date(Date.now() + 3 * 86_400_000));
    expect((await save(await db.appointment.findUniqueOrThrow({ where: { id } }), { scheduledAt: later })).ok).toBe(true);
    expect((await db.appointment.findUniqueOrThrow({ where: { id } })).startedAt).toBeNull();
  });
  it("le temps prévu reste entre 15 minutes et 10 heures", async () => {
    const { id } = await book({ durationMin: 580 });
    expect((await moveCar(id, "longer")).ok).toBe(false);
    await db.appointment.update({ where: { id }, data: { durationMin: 30 } });
    expect((await moveCar(id, "shorter")).ok).toBe(false);
    expect((await moveCar(id, "longer")).ok).toBe(true);
  });
});

describe("à envoyer", () => {
  it("compte pareil à l'accueil et dans la liste, et se vide par une remise en main propre", async () => {
    const { id } = await book();
    await bill(id);
    const invoice = await db.invoice.findFirstOrThrow();
    const counts = async () => [
      (await readWorkshop(undefined, parisBounds())).filter(({ stage }) => stage === "send").length,
      await db.invoice.count({ where: INVOICE_TO_GIVE }),
    ];
    expect(await counts()).toEqual([1, 1]);
    expect((await handInvoice(invoice.id)).ok).toBe(true);
    expect(await counts()).toEqual([0, 0]);
    expect(await db.invoice.findFirstOrThrow()).toMatchObject({ sentAt: null, handedAt: expect.any(Date) });
  });
});

describe("boutique", () => {
  it("un article sans prix n'est pas proposé à zéro euro, et deux tailles gardent chacune leur prix", async () => {
    await product({ name: "Sans prix", priceCents: 0 });
    await product({ width: 195, height: 65, diameter: 15 });
    await product({ width: 225, height: 45, diameter: 17, priceCents: 9000 });
    const book = await readPriceBook("CENTRALE");
    expect(book).toHaveLength(2);
    expect(book).toEqual(expect.arrayContaining([{ label: "Pneu 195/65 R15", price: "50,00" }, { label: "Pneu 225/45 R17", price: "90,00" }]));
  });
  it("deux fiches du même nom au même instant ne parlent pas de référence", async () => {
    const { categoryId } = await product();
    const create = (index: number) => {
      const form = new FormData();
      for (const [name, value] of Object.entries({ name: "Jumeau", condition: "NEUF", priceCents: "10", stock: "1", categoryId, reference: `J${index}` })) form.append(name, value);
      return saveProduct(form);
    };
    const results = await Promise.all([0, 1, 2, 3].map(create));
    const refused = results.flatMap((result) => (result.ok ? [] : [result.message]));
    expect(refused.length).toBeGreaterThan(0);
    for (const message of refused) expect(message).toMatch(/nom/);
    expect((await create(await db.product.count({ where: { reference: "J0" } }) ? 0 : 1)).errors).toHaveProperty("reference");
  });
  it("effacer un client pendant qu'il réserve ne perd aucun stock", async () => {
    for (let round = 0; round < 10; round++) {
      const phone = `+3363998300${round}`;
      const { id: productId } = await product();
      const { id } = await db.customer.create({ data: { name: "A", phone } });
      await Promise.allSettled([
        placeOrder({ name: "A", phone, email: "", message: "", withFitting: false, payNow: false, items: [{ id: productId, quantity: 2 }] }),
        deleteCustomer(id),
      ]);
      const kept = await db.orderItem.count({ where: { productId } });
      expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).stock).toBe(kept ? 3 : 5);
    }
  });
});

describe("catalogue d'un fournisseur", () => {
  const page = (first: number, count: number) => ({
    url: new URL("https://fournisseur.example/products.json"),
    type: "application/json",
    body: Buffer.from(JSON.stringify({
      products: Array.from({ length: count }, (_, index) => ({ title: `Pièce ${first + index}`, variants: [{ id: first + index, price: "10" }] })),
    })),
  });
  const answer = (pages: (number: number) => ReturnType<typeof page>) =>
    vi.mocked(safeFetch).mockImplementation(async (link) => pages(Number(new URL(String(link)).searchParams.get("page"))));
  const cut = (number: number) => {
    if (number > 2) throw new SupplierError("Le site met trop de temps à répondre.");
    return page(number * 1000, 250);
  };
  const connect = () => db.supplier.create({ data: { name: "F", url: "https://fournisseur.example/" } });
  const ids = async () => (await db.supplierItem.findMany({ orderBy: { id: "asc" }, select: { id: true } })).map(({ id }) => id);

  it("garde les pages lues la première fois, puis ne touche à rien si la lecture s'arrête en route", async () => {
    const { id } = await connect();
    answer(cut);
    expect(await syncSupplier(id)).toEqual({ count: 500, missing: "suite" });
    const before = await ids();
    expect(before).toHaveLength(500);
    await expect(syncSupplier(id)).rejects.toThrow(SupplierError);
    expect(await ids()).toEqual(before);
    answer((number) => page(number * 1000, number > 3 ? 0 : 250));
    expect(await syncSupplier(id)).toEqual({ count: 750, missing: "" });
  });
  it("dit quand la limite est atteinte", async () => {
    const { id } = await connect();
    answer((number) => page(number * 1000, 250));
    expect(await syncSupplier(id)).toEqual({ count: 2000, missing: "plafond" });
  });
});

describe("terminer et facturer", () => {
  it("un travail facturé en avance porte la date du jour", async () => {
    const { id } = await book({ scheduledAt: new Date(Date.now() + 5 * 86_400_000) });
    await bill(id);
    expect((await db.invoice.findFirstOrThrow()).serviceDate.toISOString().slice(0, 10)).toBe(toParisInput(new Date()).slice(0, 10));
  });
  it("un double envoi fait une seule facture et termine la voiture", async () => {
    const { id } = await book();
    const key = crypto.randomUUID();
    const results = await Promise.all([bill(id, key), bill(id, key), bill(id)]);
    expect(results.filter(({ ok }) => ok).length).toBeGreaterThan(0);
    expect(await db.invoice.count()).toBe(1);
    expect((await db.appointment.findUniqueOrThrow({ where: { id } })).status).toBe("TERMINE");
  });
  it("sans prix, rien n'est facturé ni terminé", async () => {
    const { id } = await book();
    expect(await bill(id, undefined, "")).toMatchObject({ ok: false, message: "Ligne 1 : vérifiez le prix." });
    expect(await db.invoice.count()).toBe(0);
    expect((await db.appointment.findUniqueOrThrow({ where: { id } })).status).toBe("CONFIRME");
  });
  it("refuse une voiture annulée", async () => {
    const { id } = await book({ status: "ANNULE" });
    expect((await bill(id)).ok).toBe(false);
  });
});

describe("chiffre du mois", () => {
  const invoice = (site: "PROLUXE" | "CENTRALE", cents: number) =>
    createInvoice({
      site, orderId: "", appointmentId: "", customerId, buyerName: "Zoé", buyerAddress: "", buyerEmail: "", buyerSiren: "",
      vehicle: "", plate: "", vin: "", firstRegistration: "", paymentMethod: "", depositCents: 0, serviceDate: "2026-12-26", lines: [{ label: "Pose", quantity: 1, unitCents: cents }],
    });
  it("retire les avoirs, sépare les garages et range au jour de Paris", async () => {
    const now = fromParisInput("2027-01-02T12:00")!;
    const [a, b, c, d] = [await invoice("PROLUXE", 10000), await invoice("PROLUXE", 5000), await invoice("CENTRALE", 700), await invoice("PROLUXE", 900)];
    const credit = await creditInvoice(b.id);
    // 23 h 30 UTC le 31 décembre, c'est déjà janvier à Paris.
    await db.invoice.update({ where: { id: a.id }, data: { issuedAt: new Date("2026-12-31T23:30:00Z") } });
    await db.invoice.updateMany({ where: { id: { in: [b.id, credit.id, c.id] } }, data: { issuedAt: fromParisInput("2027-01-02T09:00")! } });
    await db.invoice.update({ where: { id: d.id }, data: { issuedAt: fromParisInput("2026-12-05T09:00")! } });
    const both = await monthlyRevenue(undefined, now);
    expect(both).toMatchObject({ current: [10000, 10700], month: "2027-01", lastMonth: "2026-12", days: 31 });
    expect(both.previous.at(-1)).toBe(900);
    expect((await monthlyRevenue("CENTRALE", now)).current).toEqual([0, 700]);
  });
});

describe("recherche et filtre", () => {
  it("retrouve une plaque avec ou sans tirets, un téléphone, un nom", async () => {
    const { id } = await book();
    for (const query of ["ab123cd", "AB-123", "06 39 98 12 34", "müller"]) {
      expect((await searchAdmin(query)).length, query).toBeGreaterThan(0);
    }
    expect((await searchAdmin("ab123cd"))[0].href).toBe(`/admin/rendez-vous/${id}`);
    for (const query of ["%", "__", "'; DROP TABLE", "\\"]) expect(await searchAdmin(query), query).toEqual([]);
  });
  it("une plaque ne ramène pas les téléphones qui contiennent ses chiffres", async () => {
    await book({ plate: "ZZ-999-ZZ" });
    expect(await searchAdmin("AB-123-CD")).toEqual([]);
    expect(await searchAdmin("0639 98 12 34")).not.toEqual([]);
  });
  it("mène à la commande par son numéro exact", async () => {
    const { id } = await product();
    const order = await placeOrder({ name: "Zoé", phone: "+33639981234", email: "", message: "", withFitting: false, payNow: false, items: [{ id, quantity: 1 }] });
    expect((await searchAdmin("müller")).map(({ href }) => href)).toContain(`/admin/commandes?numero=${order.number}`);
  });
  it("reste dans le garage choisi", async () => {
    await book();
    await product({ name: "Clio, pièce" });
    expect((await searchAdmin("clio", "PROLUXE")).map(({ group }) => group)).toEqual(["Voitures"]);
    expect((await searchAdmin("clio", "CENTRALE")).map(({ group }) => group)).toEqual(["Produits"]);
    expect(await searchAdmin("müller", "CENTRALE")).toEqual([]);
  });
  it("range les clients par garage, et garde les fiches neuves partout", async () => {
    const count = (site: "PROLUXE" | "CENTRALE") => db.customer.count({ where: customersOf(site) });
    expect([await count("PROLUXE"), await count("CENTRALE")]).toEqual([1, 1]);
    await book();
    expect([await count("PROLUXE"), await count("CENTRALE")]).toEqual([1, 0]);
  });
});
