import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ requireAdmin: async () => ({ id: "atelier" }) }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("next/server", () => ({ after: (job: () => unknown) => void job() }));
vi.mock("@/lib/ai", async (original) => ({ ...(await original<object>()), isAiReady: () => true, askJson: vi.fn() }));

import { readInvoiceSentence, submitInvoice } from "@/app/actions/admin-invoices";
import { askJson } from "@/lib/ai";
import { sameBuyer } from "@/lib/buyer-name";
import { db } from "@/lib/db";
import { checkDraft, type Spoken } from "@/lib/invoice-draft";
import { issuerSchema } from "@/lib/invoice-schemas";
import { KNOWN_ISSUERS } from "@/lib/known-issuer";

const today = "2026-12-30";
const line = (more: Partial<Spoken["lines"][number]> = {}): Spoken["lines"][number] => ({
  label: "Pare-brise", quantity: 1, price: 450, priceFor: "UNITE", tax: "TTC", discount: false, ...more,
});
const spoken = (more: Partial<Spoken> = {}): Spoken => ({
  buyerName: "", buyerAddress: "", buyerEmail: "", buyerSiren: "", vehicle: "", plate: "", vin: "", firstRegistration: "",
  serviceDate: "", paymentMethod: "", deposit: null, lines: [line()], ...more,
});
const check = (text: string, more: Partial<Spoken> = {}, vatExempt = false) => checkDraft(spoken(more), text, { today, vatExempt });

describe("phrase lue par l'IA", () => {
  it("remplit ce qui est dit", () => {
    const text = "Clio de M. Martin, AB 123 CD, pare-brise posé 450 €, payé par carte, paul.martin@exemple.fr, 3 rue de l'Église 78 680 Epone";
    expect(check(text, {
      buyerName: "Monsieur Martin", vehicle: "Clio", plate: "AB-123-CD", paymentMethod: "Carte bancaire",
      buyerEmail: "paul.martin@exemple.fr", buyerAddress: "3 rue de l'Église, 78680 Épône",
    })).toEqual({
      fields: {
        buyerName: "Monsieur Martin", vehicle: "Clio", plate: "AB-123-CD", paymentMethod: "Carte bancaire",
        buyerEmail: "paul.martin@exemple.fr", buyerAddress: "3 rue de l'Église, 78680 Épône",
      },
      lines: [{ label: "Pare-brise", quantity: "1", price: "450,00" }],
      missing: [],
      unread: [],
      toCheck: [],
      recap: ["450,00 € TTC", "envoi à paul.martin@exemple.fr", "notée payée, carte bancaire"],
    });
  });

  it("retire tout ce que le modèle invente", () => {
    const { fields, lines, missing, unread } = check("pare-brise de la Clio", {
      buyerName: "Paul Durand", buyerAddress: "12 rue Neuve", buyerEmail: "paul@exemple.fr", buyerSiren: "949970891", vehicle: "Renault Clio",
      plate: "ZZ-999-ZZ", vin: "VF1RFB00X56789012", firstRegistration: "2019-03-12", paymentMethod: "Espèces", deposit: 100,
      serviceDate: "2027-05-01", lines: [line({ price: 389 }), line({ label: "Pneu 205/55 R16", quantity: 4 })],
    });
    expect(fields).toEqual({});
    expect(lines).toEqual([{ label: "Pare-brise", quantity: "1", price: "" }, { label: "", quantity: "", price: "" }]);
    expect(missing).toEqual(["le nom du client", "une désignation", "une quantité", "un prix"]);
    expect(unread).toEqual(["l'adresse", "l'e-mail", "le SIREN", "la voiture", "l'immatriculation", "le VIN", "la mise en circulation", "le règlement", "l'acompte"]);
  });

  it("lit les montants comme on les écrit", () => {
    for (const [text, price, read] of [
      ["1 450,50 €", 1450.5, "1450,50"], ["1.450 euros", 1450, "1450,00"], ["89.90", 89.9, "89,90"],
      ["12 € 50", 12.5, "12,50"], ["12 euros 50", 12.5, "12,50"], ["450€", 450, "450,00"],
    ] as const) expect(check(text, { lines: [line({ price })] }).lines[0].price, text).toBe(read);
    expect(check("450 €", { lines: [line({ price: 45 })] }).lines[0].price).toBe("");
  });

  it("partage un prix d'ensemble sans perdre un centime", () => {
    const four = (text: string, price: number) => check(text, { lines: [line({ label: "Pneu", quantity: 4, price, priceFor: "ENSEMBLE" })] }).lines[0];
    expect(four("quatre pneus 360 € le tout", 360)).toEqual({ label: "Pneu", quantity: "4", price: "90,00" });
    expect(four("4 pneus 99,99 le tout", 99.99)).toEqual({ label: "4 × Pneu", quantity: "1", price: "99,99" });
  });

  it("ajoute la TVA d'un prix hors taxes, et seulement s'il est dit hors taxes", () => {
    const net = { lines: [line({ price: 100, tax: "HT" as const })] };
    expect(check("100 € HT", net).lines[0].price).toBe("120,00");
    expect(check("100 €", net).lines[0].price).toBe("");
    expect(check("100 € HT", net, true).lines[0].price).toBe("100,00");
  });

  it("passe une remise en négatif", () => {
    expect(check("remise de 20 €", { lines: [line({ label: "Remise", price: 20, discount: true })] }).lines[0].price).toBe("-20,00");
  });

  it("comprend un e-mail dicté et une date écrite", () => {
    const { fields } = check("paul point martin arobase exemple point fr, mise en circulation le 12/03/2019, fait hier", {
      buyerEmail: "paul.martin@exemple.fr", firstRegistration: "2019-03-12", serviceDate: "2026-12-29",
    });
    expect(fields).toEqual({ buyerEmail: "paul.martin@exemple.fr", firstRegistration: "2019-03-12", serviceDate: "2026-12-29" });
  });
});

describe("pièges trouvés à la relecture", () => {
  const paid = (text: string, paymentMethod: Spoken["paymentMethod"], more: Partial<Spoken> = {}) => check(text, { paymentMethod, ...more }).fields.paymentMethod;

  it("ne marque payé que ce qui est dit payé, en une fois", () => {
    expect(paid("450 €, payé carte", "Carte bancaire")).toBe("Carte bancaire");
    expect(paid("450 € réglés en espèces", "Espèces")).toBe("Espèces");
    expect(paid("450 € par virement", "Virement")).toBe("Virement");
    for (const [text, method] of [
      ["il paiera par carte demain", "Carte bancaire"], ["pas encore payé, il fera un chèque", "Chèque"],
      ["copie de la carte grise reçue, payé", "Carte bancaire"], ["payé moitié carte moitié espèces", "Carte bancaire"], ["450 € par carte", "Carte bancaire"],
    ] as const) expect(paid(text, method), text).toBeUndefined();
    expect(paid("acompte de 100 € payé en espèces", "Espèces", { deposit: 100 })).toBeUndefined();
  });

  it("lit un montant en entier, jamais un morceau ni un pourcentage", () => {
    for (const [text, price] of [
      ["moteur 1.450 euros", 1.45], ["moteur 1 450 €", 450], ["ampoule 12 € 50", 12], ["remise de 10 %", 10], ["remise de 10 pour cent", 10], ["1450,50 €", 1450],
    ] as const) expect(check(text, { lines: [line({ price })] }).lines[0].price, text).toBe("");
    expect(check("4 pneus 205/55 R16 450 €", { lines: [line({ label: "Pneus 205/55 R16", quantity: 4, price: 450 })] }).lines[0]).toEqual({
      label: "Pneus 205/55 R16", quantity: "4", price: "450,00",
    });
  });

  it("ne prend pas une plaque pour du hors taxes, ni l'inverse", () => {
    for (const text of ["Clio AB-123-HT, pare-brise 450 €", "HT 456 KL, 450 €", "AB123HT 450 €"]) expect(check(text).lines[0].price, text).toBe("450,00");
    const net = { lines: [line({ price: 100, tax: "HT" as const })] };
    for (const text of ["100 € hors TVA", "100 € + TVA", "100 euros HTVA"]) expect(check(text, net).lines[0].price, text).toBe("120,00");
    const mixed = check("main d'œuvre 100 € HT, pare-brise 450 €", { lines: [line({ label: "Main d'œuvre", price: 100, tax: "HT" }), line()] });
    expect(mixed.lines.map(({ price }) => price)).toEqual(["120,00", "450,00"]);
    expect(mixed.toCheck).toEqual(["si les prix sont HT ou TTC"]);
  });

  it("ne note pas payé ce qui le sera, ou en partie", () => {
    for (const text of [
      "le client paye par carte à la livraison", "Martin paye par carte", "il règle par carte à la fin du mois", "solde par carte",
      "800 €, franchise de 100 € payée par carte, AXA prend en charge", "450 €, a payé 200 € par carte", "payé en 3 fois par carte",
    ]) expect(paid(text, "Carte bancaire"), text).toBeUndefined();
    for (const text of ["450 € paye carte", "a payé 450 € par carte", "réglé par carte, sans remise"]) expect(paid(text, "Carte bancaire"), text).toBe("Carte bancaire");
    expect(check("2000 €, acompte de 500 € à verser", { deposit: 500 }).fields.depositCents).toBeUndefined();
  });

  it("garde les bonnes valeurs des phrases de tous les jours", () => {
    expect(check("parebrise posé 450€", { lines: [line({ label: "Pare-brise posé" })] }).lines[0]).toEqual({ label: "Pare-brise posé", quantity: "1", price: "450,00" });
    const discount = check("pare-brise 450 € 20 € de remise", { lines: [line(), line({ label: "Remise", price: 20, discount: true })] });
    expect(discount.lines.map(({ price }) => price)).toEqual(["450,00", "-20,00"]);
    for (const text of ["450 € 06 12 34 56 78", "M. Roy,pare-brise,450€"]) expect(check(text).lines[0].price, text).toBe("450,00");
    expect(check("1h20 de main d'œuvre à 60 € de l’heure", { lines: [line({ label: "Main d'œuvre", quantity: 1.3333, price: 60 })] })).toMatchObject({ lines: [{ quantity: "1,33" }], toCheck: [] });
    expect(check("mise en circulation 12 03 2019", { firstRegistration: "2019-03-12" }).fields.firstRegistration).toBe("2019-03-12");
    for (const [text, buyerEmail] of [
      ["paul martin 78 arobase gmail point com", "paulmartin78@gmail.com"], ["jean tiret du bas martin arobase gmail point com", "jean_martin@gmail.com"],
    ]) expect(check(text, { buyerEmail }), text).toMatchObject({ fields: { buyerEmail }, toCheck: ["l'e-mail dicté"] });
    expect(check("paul.martin @ exemple . fr", { buyerEmail: "paul.martin@exemple.fr" }).fields.buyerEmail).toBe("paul.martin@exemple.fr");
  });

  it("doute d'un prix ligne par ligne", () => {
    expect(check("4 pneus 360 €, tout est payé", { lines: [line({ label: "Pneus", quantity: 4, price: 360 })] }).toCheck).toEqual(["le prix à la pièce"]);
    const two = [line({ label: "Pneus", quantity: 4, price: 90 }), line({ label: "Disques", quantity: 2, price: 120 })];
    expect(check("4 pneus à 90 € pièce, 2 disques 120 €", { lines: two }).toCheck).toEqual(["le prix à la pièce"]);
  });

  it("suit la phrase quand le modèle la contredit", () => {
    expect(check("M. Roy, pare-brise 450 € HT-456-KL").lines[0].price).toBe("450,00");
    const four = (text: string, more: Partial<Spoken["lines"][number]>) => check(text, { lines: [line({ label: "Pneus", quantity: 4, ...more })] });
    expect(four("4 pneus 360 € le tout", { price: 360 }).recap).toEqual(["360,00 € TTC"]);
    expect(four("4 pneus à 90 € pièce", { price: 90, priceFor: "ENSEMBLE" }).recap).toEqual(["360,00 € TTC"]);
    expect(four("4 pneus à 90 € pièce", { price: 90, quantity: 1 }).toCheck).toEqual(["la quantité"]);
    expect(check("450 €, remise de 50 €", { lines: [line(), line({ label: "Remise", price: 50 })] }).recap).toEqual(["400,00 € TTC"]);
    expect(check("450 € après remise de 50 €", { lines: [line(), line({ label: "Remise", price: 50, discount: true })] }).toCheck).toEqual(["la remise"]);
    const total = { lines: [line(), line({ label: "Pose", price: 80 }), line({ label: "Total", price: 530 })] };
    expect(check("pare-brise 450 €, pose 80 €, total 530 €", total)).toMatchObject({ recap: ["530,00 € TTC"], toCheck: [] });
    expect(check("pare-brise 450 €, pose 80 €, total 500 €", total).toCheck).toEqual(["le total"]);
    for (const text of ["il versera un acompte de 500 €", "il doit un acompte de 500 €"]) expect(check(text, { deposit: 500 }).fields.depositCents, text).toBeUndefined();
  });

  it("ne confond pas deux clients qui partagent un mot", () => {
    for (const [one, other] of [["Paul Martin", "Paul Durand"], ["Garage Dupont", "Garage Leroy"], ["SARL Bati", "SARL Toit"], ["Auto de la Seine", "Mme de Souza"], ["M.", "Mme"]]) {
      expect(sameBuyer(one, other), one).toBe(false);
    }
    expect(sameBuyer("M. Martin", "Paul MARTIN")).toBe(true);
  });

  it("n'accepte un acompte que s'il est nommé", () => {
    expect(check("450 € payé", { deposit: 450 }).fields.depositCents).toBeUndefined();
    expect(check("2000 €, acompte de 30 %", { deposit: 30 }).fields.depositCents).toBeUndefined();
    expect(check("450 €, acompte de 100 €", { deposit: 100 }).fields.depositCents).toBe("100,00");
  });

  it("reconnaît le hors taxes comme on l'écrit, et garde le total au centime", () => {
    for (const text of ["100HT", "100 € H.T.", "100 € hors-taxes"]) {
      expect(check(text, { lines: [line({ price: 100, tax: "HT" })] }).lines[0].price, text).toBe("120,00");
      expect(check(text, { lines: [line({ price: 100, tax: "TTC" })] }).lines[0].price, text).toBe("120,00");
    }
    expect(check("100 vis à 0,12 € HT pièce", { lines: [line({ label: "Vis", quantity: 100, price: 0.12, tax: "HT" })] }).lines[0]).toEqual({
      label: "100 × Vis", quantity: "1", price: "14,40",
    });
  });

  it("laisse vide une quantité qu'il n'a pas lue, et lit les heures", () => {
    const work = { label: "Main d'œuvre", quantity: 1.5, price: 60 };
    expect(check("1h30 de main d'œuvre à 60 € de l'heure", { lines: [line(work)] }).lines[0]).toEqual({ label: "Main d'œuvre", quantity: "1,5", price: "60,00" });
    const unread = check("une heure et demie de main d'œuvre à 60 €", { lines: [line(work)] });
    expect(unread.lines[0]).toEqual({ label: "Main d'œuvre", quantity: "", price: "" });
    expect(unread.missing).toContain("la quantité");
    expect(check("vingt pneus à 80 € pièce", { lines: [line({ label: "Pneus", quantity: 20, price: 80 })] }).lines[0].quantity).toBe("20");
  });

  it("signale un prix qui peut valoir pour une pièce ou pour tout", () => {
    const four = { lines: [line({ label: "Pneus", quantity: 4, price: 360 })] };
    expect(check("4 pneus 360 €", four).toCheck).toEqual(["le prix à la pièce"]);
    expect(check("4 pneus 360 € pièce", four).toCheck).toEqual([]);
  });

  it("n'accepte que l'adresse mail exacte", () => {
    for (const [text, buyerEmail] of [
      ["jean.martin@exemple.fr", "martin@exemple.fr"], ["jean_martin@exemple.fr", "jean.martin@exemple.fr"], ["Martin, gmail.com je ne sais pas", "martin@gmail.com"],
    ]) expect(check(text, { buyerEmail }).fields.buyerEmail, text).toBeUndefined();
    expect(check("mail : Jean.Martin @ exemple.fr.", { buyerEmail: "jean.martin@exemple.fr" }).fields.buyerEmail).toBe("jean.martin@exemple.fr");
  });

  it("compare des mots entiers et ne crée ni civilité, ni désignation, ni date", () => {
    expect(check("Martinez, 12 rue Neuve", { buyerName: "Martin", buyerAddress: "2 rue Neuve" }).fields).toEqual({});
    expect(check("Martin", { buyerName: "Madame Martin" }).fields.buyerName).toBe("Martin");
    for (const buyerName of ["Monsieur", "Мартин"]) expect(check("Martin, monsieur", { buyerName }).fields.buyerName, buyerName).toBeUndefined();
    expect(check("pare-brise 450 €", { lines: [line({ label: "Pare-brise chauffant" })] }).lines[0].label).toBe("");
    expect(check("circulation 12/03/2019", { firstRegistration: "2019-12-03" }).fields).toEqual({});
    const invented = check("pare-brise 450 €", { serviceDate: "2026-03-01" });
    expect(invented.fields).toEqual({});
    expect(invented.toCheck).toEqual(["la date du travail"]);
    expect(check("fait lundi", { serviceDate: "2026-12-28" }).fields.serviceDate).toBe("2026-12-28");
    expect(check("fait le 12 décembre", { serviceDate: "2026-12-12" }).fields.serviceDate).toBe("2026-12-12");
  });
});

describe("dans le back-office", () => {
  beforeEach(async () => {
    vi.mocked(askJson).mockReset();
    await db.requestLimit.deleteMany();
  });

  it("propose un brouillon sans rien enregistrer", async () => {
    vi.mocked(askJson).mockResolvedValue(spoken({ buyerName: "M. Martin" }));
    const before = await db.invoice.count();
    const result = await readInvoiceSentence({ site: "PROLUXE", buyer: "", text: "M. Martin, pare-brise 450 €" });
    expect(result).toMatchObject({ draft: { fields: { buyerName: "M. Martin" }, missing: [] } });
    expect(await db.invoice.count()).toBe(before);
  });

  it("ne mélange pas le client ouvert et celui de la phrase", async () => {
    vi.mocked(askJson).mockResolvedValue(spoken({ buyerName: "M. Martin" }));
    const text = "M. Martin, pare-brise 450 €";
    expect(await readInvoiceSentence({ site: "PROLUXE", buyer: "Mme Durand", text })).toMatchObject({ ok: false, message: expect.stringContaining("Mme Durand") });
    expect(await readInvoiceSentence({ site: "PROLUXE", buyer: "Paul Martin", text })).toMatchObject({ draft: { fields: {}, missing: [] } });
    // Un nom proposé puis rejeté : on ne sait pas de qui on parle, rien n'entre dans la fiche.
    vi.mocked(askJson).mockResolvedValue(spoken({ buyerName: "Paul Dupont", buyerEmail: "dupont@exemple.fr" }));
    expect(await readInvoiceSentence({ site: "PROLUXE", buyer: "Mme Durand", text: "Dupond dupont@exemple.fr 450 €" })).toHaveProperty("ok", false);
  });

  it("rend la main quand l'IA tombe, sans écrire la phrase dans les journaux", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(askJson).mockRejectedValueOnce(new Error("M. Martin 450"));
    expect(await readInvoiceSentence({ site: "PROLUXE", buyer: "", text: "M. Martin, 450 €" })).toHaveProperty("ok", false);
    expect(JSON.stringify(log.mock.calls)).not.toContain("Martin");
    log.mockRestore();
  });

  it("refuse une phrase vide sans appeler l'IA", async () => {
    expect(await readInvoiceSentence({ site: "PROLUXE", buyer: "", text: "  " })).toHaveProperty("ok", false);
    expect(askJson).not.toHaveBeenCalled();
  });
});

describe("première facture d'un garage", () => {
  // La base d'essai est partagée : les autres tests posent leur propre identité.
  const clean = async () => {
    await db.invoice.deleteMany({ where: { site: "CENTRALE" } });
    await db.issuer.deleteMany({ where: { site: "CENTRALE" } });
  };
  afterAll(clean);

  const send = (identity: boolean) => {
    const form = new FormData();
    const values = {
      id: crypto.randomUUID(), site: "CENTRALE", buyerName: "Client d'essai", serviceDate: "2026-12-29", label: "Pneu", quantity: "1",
      price: "90", code: "", send: "non", ...(identity && { identity: "on" }),
    };
    for (const [name, value] of Object.entries(values)) form.append(name, value);
    return submitInvoice(form);
  };

  it("connaît une identité valable pour chaque garage", () => {
    for (const known of Object.values(KNOWN_ISSUERS)) expect(issuerSchema.parse(known)).toEqual(known);
  });

  it("demande un accord une seule fois", async () => {
    await clean();
    expect(await send(false)).toMatchObject({ ok: false, errors: { identity: expect.any(String) } });
    expect(await db.issuer.count({ where: { site: "CENTRALE" } })).toBe(0);
    expect(await db.invoice.count({ where: { site: "CENTRALE" } })).toBe(0);
    await send(true);
    await send(false);
    expect(await db.invoice.count({ where: { site: "CENTRALE" } })).toBe(2);
    expect(await db.issuer.findUnique({ where: { site: "CENTRALE" } })).toMatchObject({ siret: "10821826400019", legalForm: "SASU" });
  });
});
