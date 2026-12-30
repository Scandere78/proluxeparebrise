import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ requireAdmin: async () => ({ id: "atelier" }) }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("next/server", () => ({ after: (job: () => unknown) => void job() }));

import { setPrice } from "@/app/actions/admin";
import { billAppointment } from "@/app/actions/admin-invoices";
import { prepare } from "@/lib/admin/assistant";
import type { Part, Proposal } from "@/lib/admin/assistant-parts";
import { askJson } from "@/lib/ai";
import { isCountSaid, isDaySaid, isPhoneSaid, isTimeSaid, onlyAmount, requestSchema, type Step } from "@/lib/assistant";
import { db } from "@/lib/db";
import { KNOWN_ISSUERS } from "@/lib/known-issuer";
import { fromParisInput } from "@/lib/paris-time";

const NOW = fromParisInput("2026-12-30T10:00")!; // Un mercredi.
const blank: Step = { task: "NONE", who: "", garage: "", date: "", time: "", name: "", phone: "", email: "", vehicle: "", plate: "", service: "", number: null, method: "" };
const run = (said: string, steps: Partial<Step>[], more: { page?: string; garage?: "PROLUXE" | "CENTRALE"; before?: string; known?: string } = {}) =>
  prepare(steps.map((step) => ({ ...blank, ...step })), { last: said, said: [more.before, said].filter(Boolean).join(" . "), known: [more.known, more.before, said].filter(Boolean).join(" . "), garage: more.garage, page: more.page ?? "/admin", now: NOW });
const one = async (said: string, step: Partial<Step>, more = {}) => (await run(said, [step], more))[0];
const act = (part: Part): Proposal => {
  if (part.kind !== "act") throw new Error(JSON.stringify(part));
  return part.proposal;
};
const car = (name: string, phone: string, data: object = {}) =>
  db.appointment.create({
    data: {
      site: "PROLUXE", service: "Remplacement de pare-brise", vehicle: "Clio", plate: "AB-123-CD", durationMin: 60, status: "CONFIRME",
      scheduledAt: fromParisInput("2026-12-30T09:00"),
      customer: { connectOrCreate: { where: { phone }, create: { phone, name } } },
      ...data,
    },
  });
const clean = async () => {
  await db.invoice.updateMany({ data: { creditedById: null } });
  await db.invoice.deleteMany();
  await db.invoiceCounter.deleteMany();
  await db.appointment.deleteMany();
  await db.order.deleteMany();
  await db.product.deleteMany();
  await db.customer.deleteMany();
  await db.issuer.deleteMany();
};
beforeEach(clean);
afterAll(async () => {
  await clean();
  await db.$disconnect();
});

describe("ce que la phrase confirme", () => {
  const day = (value: string, text: string) => isDaySaid(value, text, "2026-12-30");
  it("les jours", () => {
    for (const [value, text] of [
      ["2026-12-31", "demain 10 h"], ["2027-01-01", "après-demain"], ["2026-12-30", "aujourd'hui"], ["2027-01-05", "mardi à 9h"],
      ["2027-01-12", "le 12 janvier"], ["2027-01-12", "12/01 à 9 h"], ["2027-01-04", "lundi 4"], ["2027-01-02", "dans 3 jours"], ["2026-12-31", "demain à 10 h, son numéro c'est le 06 12 34 56 78"], ["2026-12-31", "de mardi à demain"], ["2027-01-05", "mardi 4 jantes"], ["2027-01-12", "le 12"],
    ]) expect(day(value, text), text).toBe(true);
    for (const [value, text] of [
      ["2026-12-31", "mets la Clio au planning"], ["2027-01-01", "demain"], ["2027-01-06", "mardi à 9h"], ["2027-01-13", "le 12 janvier"], ["2027-01-12", "mardi 19 janvier"], ["2027-01-12", "mardi 19"],
      ["2027-01-12", "le 12 h"], ["2027-02-30", "le 30 février"], ["2026-12-30", "demain"], ["", "demain"],
    ]) expect(day(value, text), text).toBe(false);
  });
  it("les heures", () => {
    for (const [value, text] of [["10:00", "à 10 h"], ["10:30", "10h30"], ["14:30", "14 h et demie"], ["15:00", "à 3 h"], ["12:00", "à midi"], ["09:45", "10 h moins le quart"], ["09:15", "9:15"], ["14:30", "14 heures trente"], ["14:00", "à quatorze heures"]])
      expect(isTimeSaid(value, text), text).toBe(true);
    for (const [value, text] of [["10:00", "demain"], ["10:00", "10 pneus"], ["11:00", "à 10 h"], ["10:00", "10h30"], ["21:00", "à 9 h"], ["10:00", "plaque AB-10-HT"]])
      expect(isTimeSaid(value, text), text).toBe(false);
  });
  it("les téléphones, les nombres et le prix", () => {
    expect(isPhoneSaid("0612345678", "son numéro 06 12 34 56 78")).toBe(true);
    expect(isPhoneSaid("+33612345678", "06.12.34.56.78")).toBe(true);
    expect(isPhoneSaid("0612345679", "06 12 34 56 78")).toBe(false);
    expect(isCountSaid(4, "quatre pneus")).toBe(true);
    expect(isCountSaid(4, "14 pneus")).toBe(false);
    expect(onlyAmount("la Clio AB-123-CD 450 €", "clio ab-123-cd")).toBe(45000);
    expect(onlyAmount("1450,50 euros")).toBe(145050);
    expect(onlyAmount("89 € 90")).toBe(8990);
    for (const text of ["450 € HT", "450 € et 80 €", "450 € avec remise", "4 pneus à 90 €", "quatre pneus 90 €", "90 € le pneu", "la 308 450 €", "clio 3 450 €", "450 € 06 12 34 56 78", "la Clio"]) expect(onlyAmount(text), text).toBeNull();
  });
});

describe("le service d'IA", () => {
  const reply = (content: string, status = 200) => vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }] }, { status }));
  it("demande un schéma strict et refuse une réponse de travers", async () => {
    const call = reply(JSON.stringify({ steps: [] }));
    expect(await askJson("consigne", "phrase", requestSchema)).toEqual({ steps: [] });
    const { response_format: format } = JSON.parse(String(call.mock.calls[0][1]?.body));
    expect(format.json_schema.strict).toBe(true);
    // Le mode strict exige chaque champ, et aucun autre.
    const step = format.json_schema.schema.properties.steps.items;
    expect(step.required.sort()).toEqual(Object.keys(step.properties).sort());
    expect(step.additionalProperties).toBe(false);
    for (const [content, status] of [["{", 200], ['{"steps":[{"task":"DELETE"}]}', 200], ["{}", 429]] as const) {
      reply(content, status);
      await expect(askJson("consigne", "phrase", requestSchema)).rejects.toThrow();
    }
    call.mockRestore();
  });
});

describe("l'atelier", () => {
  it("prépare le geste sur la voiture dite, et rien d'autre", async () => {
    const clio = await car("Paul Martin", "+33611111111");
    await car("Anne Durand", "+33622222222", { plate: "EF-456-GH" });
    const proposal = act(await one("la clio de martin est finie", { task: "FINISH", who: "clio martin" }));
    expect(proposal.job).toEqual({ do: "car", id: clio.id, move: "finish", back: "unfinish" });
    expect((await db.appointment.findUniqueOrThrow({ where: { id: clio.id } })).status).toBe("CONFIRME");
    expect(act(await one("ab123cd est finie", { task: "FINISH", who: "AB-123-CD" })).job).toMatchObject({ id: clio.id });
  });
  it("demande laquelle quand deux voitures vont, et retire un nom inventé", async () => {
    await car("Paul Martin", "+33611111111");
    await car("Anne Durand", "+33622222222", { plate: "EF-456-GH" });
    const part = await one("la clio est finie", { task: "FINISH", who: "clio martin" });
    expect(part.kind === "choose" && part.choices).toHaveLength(2);
    // Un seul candidat, mais le nom vient du modèle : le garage confirme.
    expect((await one("la clio ef456gh est finie", { task: "FINISH", who: "ef456gh martin" })).kind).toBe("choose");
    expect((await one("la golf est finie", { task: "FINISH", who: "golf" })).kind).toBe("ask");
  });
  it("comprend « elle » sur une fiche ouverte", async () => {
    const clio = await car("Paul Martin", "+33611111111");
    await car("Anne Durand", "+33622222222");
    expect(act(await one("elle est finie", { task: "FINISH" }, { page: `/admin/rendez-vous/${clio.id}` })).job).toMatchObject({ id: clio.id });
  });
  it("« préviens-le » garde la personne nommée avant, pas la fiche ouverte", async () => {
    await car("Paul Martin", "+33611111111", { status: "TERMINE" });
    const other = await car("Anne Durand", "+33622222222", { status: "TERMINE", contactEmail: "anne@exemple.test" });
    const step: Partial<Step> = { task: "WRITE_READY", who: "Martin" };
    const page = `/admin/rendez-vous/${other.id}`;
    expect(JSON.stringify(await one("préviens-le", step, { page, known: "la clio de martin est finie" }))).not.toContain("Durand");
    expect((await one("préviens-le", step, { page })).kind).toBe("ask");
  });
  it("ne prend ni Martinez pour Martin, ni la semaine prochaine pour aujourd'hui", async () => {
    await car("Luc Martinez", "+33633333333");
    expect((await one("la clio de martin est finie", { task: "FINISH", who: "clio martin" })).kind).toBe("choose");
    await car("Anne Durand", "+33622222222", { scheduledAt: fromParisInput("2027-01-06T09:00") });
    const later = await one("la clio de durand est finie", { task: "FINISH", who: "clio durand" });
    expect(later.kind === "choose" && later.choices[0].proposal.facts.join()).toContain("6 janvier");
  });
  it("enchaîne finir puis rendre les clés, sur la même voiture", async () => {
    const clio = await car("Paul Martin", "+33611111111");
    await car("Anne Durand", "+33622222222", { plate: "EF-456-GH" });
    const parts = await run("la clio de martin est finie et il l'a reprise", [{ task: "FINISH", who: "clio martin" }, { task: "GIVE_BACK" }]);
    expect(parts.map((part) => act(part).job)).toMatchObject([{ id: clio.id, move: "finish" }, { id: clio.id, move: "giveBack" }]);
    expect((await one("la clio de martin est repartie", { task: "GIVE_BACK", who: "clio martin" })).kind).toBe("say");
  });
  it("déplace en gardant l'heure ou le jour non dits", async () => {
    await car("Paul Martin", "+33611111111", { scheduledAt: fromParisInput("2026-12-31T09:00") });
    const move = async (said: string, step: Partial<Step>) => act(await one(said, { task: "MOVE_CAR", who: "martin", ...step })).job;
    expect(await move("martin mardi", { date: "2027-01-05" })).toMatchObject({ next: { at: "2027-01-05T09:00" } });
    expect(await move("martin à 14 h", { time: "14:00" })).toMatchObject({ next: { at: "2026-12-31T14:00" } });
    const moved = await run("décale martin à jeudi 14 h et préviens-le", [{ task: "MOVE_CAR", who: "martin", date: "2026-12-31", time: "14:00" }, { task: "WRITE_DATE", who: "martin" }]);
    expect(moved.map((part) => act(part).job.do)).toEqual(["move"]);
    const accepted = await run("accepte martin mais à 14 h", [{ task: "CONFIRM", who: "martin" }, { task: "MOVE_CAR", who: "martin", time: "14:00" }]);
    expect(accepted.map((part) => act(part).job.do)).toEqual(["move"]);
    expect((await one("martin la semaine prochaine à 14 h", { task: "MOVE_CAR", who: "martin", time: "14:00" })).kind).toBe("ask");
    expect((await one("martin jeudi à 14 h 20", { task: "MOVE_CAR", who: "martin", date: "2026-12-31", time: "15:00" })).kind).toBe("ask");
    expect((await one("martin hier", { task: "MOVE_CAR", who: "martin", date: "2026-12-29" })).kind).toBe("say");
  });
});

describe("un nouveau rendez-vous", () => {
  const step: Partial<Step> = { task: "ADD_CAR", garage: "PROLUXE", service: "Remplacement de pare-brise", name: "Karim Benali", phone: "0612345678", vehicle: "Golf", date: "2026-12-31", time: "10:00" };
  const said = "Karim Benali, 06 12 34 56 78, Golf, pare-brise demain à 10 h";
  it("est complet, ou dit ce qui manque", async () => {
    expect(act(await one(said, step)).job).toMatchObject({ do: "add", fields: { phone: "+33612345678", scheduledAt: "2026-12-31T10:00", durationMin: "90", vehicle: "Golf", plate: "" } });
    expect(await one("Karim Benali pare-brise demain", step)).toEqual({ kind: "ask", text: "Il me manque l'heure et son téléphone.", hits: undefined });
    expect(await one(said, { ...step, time: "08:00" })).toMatchObject({ kind: "ask", text: "Il me manque l'heure." });
  });
  it("la dernière date dite l'emporte sur la première", async () => {
    const before = "Karim Benali, 06 12 34 56 78, Golf, pare-brise mardi à 9 h";
    expect(act(await one("non, plutôt le 14 janvier", { ...step, date: "2027-01-14", time: "09:00" }, { before })).job).toMatchObject({ fields: { scheduledAt: "2027-01-14T09:00" } });
  });
  it("accepte « non, aujourd'hui » après un autre jour", async () => {
    const before = "Karim Benali, 06 12 34 56 78, Golf, pare-brise mardi à 9 h";
    expect(act(await one("non, aujourd'hui à 17 h", { ...step, date: "2026-12-30", time: "17:00" }, { before })).job).toMatchObject({ fields: { scheduledAt: "2026-12-30T17:00" } });
  });
  it("« est là » commence maintenant, sauf si un autre jour est dit", async () => {
    const here = { ...step, date: "", time: "" };
    expect(act(await one("Karim Benali est là, pare-brise, 06 12 34 56 78", here)).job).toMatchObject({ fields: { start: "oui" } });
    for (const text of ["Karim Benali est là, pare-brise demain, 06 12 34 56 78", "c'est la Golf de Karim Benali, pare-brise, 06 12 34 56 78"])
      expect((await one(text, here)).kind, text).toBe("ask");
  });
  it("dit chez qui va le numéro, et demande le garage et le travail", async () => {
    await db.customer.create({ data: { name: "Anne Durand", phone: "+33612345678" } });
    expect(act(await one(said, step)).facts.join()).toContain("Anne Durand");
    expect((await one(said, { ...step, garage: "" })).kind).toBe("choose");
    expect(await one("Karim Benali, 06 12 34 56 78, demain à 10 h", { ...step, service: "" })).toMatchObject({ text: "Il me manque le travail à faire." });
    expect(act(await one("Karim Benali, la clim, 06 12 34 56 78, demain à 10 h", { ...step, service: "Mécanique" })).facts.join()).toContain("à vérifier");
  });
  it("retrouve le téléphone d'un client connu, sauf s'ils sont deux", async () => {
    await db.customer.create({ data: { name: "Karim Benali", phone: "+33699999999", email: "k@exemple.test" } });
    const text = "Karim Benali pare-brise demain à 10 h";
    expect(act(await one(text, step)).job).toMatchObject({ fields: { phone: "+33699999999", email: "k@exemple.test" } });
    await db.customer.create({ data: { name: "Karim Benali", phone: "+33688888888" } });
    expect(await one(text, step)).toMatchObject({ kind: "ask" });
  });
});

describe("les factures", () => {
  const issuer = () => db.issuer.create({ data: { site: "PROLUXE", ...KNOWN_ISSUERS.PROLUXE } });
  const toForm = (fields: Record<string, string>) => {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    return form;
  };
  it("un travail et un prix : prête, payée comme dit, et créée une seule fois", async () => {
    await issuer();
    const clio = await car("Paul Martin", "+33611111111", { startedAt: NOW });
    const { job, facts } = act(await one("facture la clio de martin 450 €, payé par carte", { task: "INVOICE", who: "clio martin", method: "Carte bancaire" }));
    expect(facts.join(" ")).toContain("450,00");
    if (job.do !== "bill") throw new Error(job.do);
    expect(await db.invoice.count()).toBe(0);
    await billAppointment(toForm(job.fields));
    await billAppointment(toForm(job.fields));
    expect(await db.invoice.findMany({ select: { totalCents: true, paidBy: true, appointmentId: true } })).toEqual([{ totalCents: 45000, paidBy: "Carte bancaire", appointmentId: clio.id }]);
  });
  it("au moindre doute, ouvre la fiche ou le formulaire", async () => {
    await car("Paul Martin", "+33611111111");
    expect((await one("facture la clio de martin 450 €", { task: "INVOICE", who: "clio martin" })).kind).toBe("open"); // Identité pas confirmée.
    await issuer();
    for (const text of ["facture la clio de martin 450 € HT", "facture la clio de martin", "facture la clio de martin 450 €, il paiera par carte demain"])
      expect((await one(text, { task: "INVOICE", who: "clio martin", method: text.includes("carte") ? "Carte bancaire" : "" })).kind, text).toBe("open");
    expect(await one("facture M. Roy 80 €", { task: "INVOICE", who: "roy" })).toMatchObject({ href: "/admin/factures/nouvelle", sentence: "facture M. Roy 80 €" });
  });
  it("ne touche pas à une ancienne facture, ni au prix d'une autre demande", async () => {
    await issuer();
    const old = await car("Paul Martin", "+33611111111");
    await billAppointment(toForm({ id: crypto.randomUUID(), appointmentId: old.id, label: "Pare-brise", quantity: "1", price: "300", buyerEmail: "" }));
    await car("Paul Martin", "+33611111111", { plate: "GH-222-JK" });
    const parts = await run("facture la clio de martin 450 €, il a payé par carte, envoie-la", [{ task: "INVOICE", who: "clio martin" }, { task: "PAID", who: "clio martin", method: "Carte bancaire" }, { task: "SEND_INVOICE" }]);
    expect(parts).toHaveLength(1);
    expect(await run("facture la clio de martin 450 € et envoie-la", [{ task: "INVOICE", who: "clio martin" }, { task: "SEND_INVOICE", who: "facture martin" }])).toHaveLength(1);
    expect((await one("facture la clio de martin, clim 80 €", { task: "INVOICE", who: "clio martin", service: "clim" })).kind).toBe("open");
    expect(act(parts[0]).job).toMatchObject({ do: "bill", fields: { price: "450,00", paymentMethod: "Carte bancaire" } });
    await car("Anne Durand", "+33622222222", { vehicle: "Golf", plate: "EF-456-GH" });
    expect((await one("facture la golf de durand", { task: "INVOICE", who: "golf durand" }, { before: "facture la clio de martin 450 €" })).kind).toBe("open");
    const both = await run("facture la clio de martin 450 € et la golf de durand", [{ task: "INVOICE", who: "clio martin" }, { task: "INVOICE", who: "golf durand" }]);
    expect(both.map(({ kind }) => kind)).toEqual(["open", "open"]);
    expect((await one("facture la golf de durand, pare-brise et calibrage 450 €", { task: "INVOICE", who: "golf durand" })).kind).toBe("open");
    expect(await one("martin a payé 200 € par carte", { task: "PAID", who: "martin", method: "Carte bancaire" })).toMatchObject({ kind: "say" });
    expect((await one("martin a payé 200 € par carte sur les 300 €", { task: "PAID", who: "martin", method: "Carte bancaire" })).kind).toBe("say");
    expect(act(await one("l'assurance a payé martin par virement", { task: "PAID", who: "martin", method: "Virement" })).job).toMatchObject({ do: "paid", method: "Virement" });
    expect((await one("martin paiera demain par carte", { task: "PAID", who: "martin", method: "Carte bancaire" })).kind).toBe("ask");
  });
  it("demande comment c'est payé", async () => {
    await issuer();
    const clio = await car("Paul Martin", "+33611111111");
    await billAppointment(toForm({ id: crypto.randomUUID(), appointmentId: clio.id, label: "Pare-brise", quantity: "1", price: "300", buyerEmail: "" }));
    const part = await one("martin a payé", { task: "PAID", who: "martin", method: "Espèces" });
    expect(part.kind === "choose" && part.choices.map(({ label }) => label)).toEqual(["Carte bancaire", "Espèces", "Virement", "Chèque"]);
    expect(act(await one("martin a payé en espèces", { task: "PAID", who: "martin", method: "Espèces" })).job).toMatchObject({ do: "paid", method: "Espèces" });
    expect(await one("qui n'a pas payé", { task: "TO_COLLECT" })).toMatchObject({ text: "300,00\u00a0€ à encaisser sur 1 facture." });
  });
});

describe("la boutique", () => {
  const product = async (data: object = {}) => {
    const category = await db.category.upsert({ where: { slug: "pneus" }, update: {}, create: { name: "Pneus", slug: "pneus" } });
    return db.product.create({ data: { slug: crypto.randomUUID(), name: "Pneu", brand: "Michelin", width: 205, height: 55, diameter: 16, priceCents: 8000, stock: 5, categoryId: category.id, ...data } });
  };
  it("change le stock et le prix du bon produit", async () => {
    const michelin = await product();
    await product({ brand: "Goodyear" });
    const who = "pneus michelin 205/55 R16";
    expect(act(await one(`ajoute 4 ${who}`, { task: "STOCK_ADD", who, number: 4 })).job).toEqual({ do: "stock", id: michelin.id, seen: 5, stock: 9 });
    expect(act(await one("ajoute 4 michelin 205 55 16", { task: "STOCK_ADD", who: "michelin 205 55 16", number: 4 })).job).toMatchObject({ id: michelin.id });
    expect((await one(`ajoute des ${who}`, { task: "STOCK_ADD", who, number: 4 })).kind).toBe("ask");
    expect((await one(`retire 9 ${who}`, { task: "STOCK_REMOVE", who, number: 9 })).kind).toBe("say");
    expect(act(await one(`${who} à 89,90 €`, { task: "PRICE", who, number: 89.9 })).job).toEqual({ do: "price", id: michelin.id, seen: 8000, cents: 8990 });
  });
  it("ne passe pas au-dessus du prix barré, ni sur un prix déjà changé", async () => {
    const { id } = await product({ beforeCents: 9000 });
    expect((await setPrice(id, 8000, 9500)).ok).toBe(false);
    expect((await setPrice(id, 7000, 7500)).ok).toBe(false);
    expect((await setPrice(id, 8000, 8500)).ok).toBe(true);
  });
  it("retrouve une pièce, et dit quand il ne sait pas", async () => {
    await product();
    expect(await one("il reste combien de michelin", { task: "FIND", who: "michelin" })).toMatchObject({ kind: "say", hits: [{ detail: expect.stringContaining("5 en stock") }] });
    expect((await one("raconte une blague", { task: "NONE" })).kind).toBe("say");
    expect(await one("ouvre les factures", { task: "OPEN", who: "factures" })).toMatchObject({ kind: "open", href: "/admin/factures" });
  });
});
