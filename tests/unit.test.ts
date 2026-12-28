import { afterEach, describe, expect, it, vi } from "vitest";
import { attempt } from "@/components/admin/attempt";
import { placeDay, weekOf } from "@/lib/admin/calendar";
import { addToCart } from "@/lib/cart";
import { newContact } from "@/lib/contact";
import { parseCsv, toCsv } from "@/lib/csv";
import { invoiceTotals, lineTotal, netUnit, parseQuantity, parseSignedEuros } from "@/lib/invoice-math";
import { invoiceSchema } from "@/lib/invoice-schemas";
import { fromParisInput, parisBounds, toParisInput } from "@/lib/paris-time";
import { readProductCsv } from "@/lib/product-import";
import { isSiren, vatNumberOf } from "@/lib/siren";
import { SERVICES } from "@/lib/sites";
import { fromCsv, fromProductPage, fromShopify, fromWooCommerce, htmlToText, readPrice, salePrice } from "@/lib/suppliers/parse";
import { isPublicAddress, parsePublicUrl, safeFetch } from "@/lib/suppliers/safe-fetch";
import { appointmentSchema, manualAppointmentSchema, normalizePhone, parseEuros, productSchema } from "@/lib/validation";

const base = new URL("https://fournisseur.example/p/1");

describe("saisies", () => {
  it("ramène un téléphone à une seule écriture", () => {
    for (const value of ["06 12 34 56 78", "+33 6 12 34 56 78", "0033612345678", "+33 (0)6.12.34.56.78"]) {
      expect(normalizePhone(value)).toBe("+33612345678");
    }
    for (const value of ["", "0612", "+1 202 555 0100", "0012345678"]) expect(normalizePhone(value)).toBeNull();
  });
  it("lit les prix français", () => {
    expect(parseEuros("1 234,5 €")).toBe(123450);
    expect(parseEuros("89,999")).toBeNull();
    expect(parseEuros("-5")).toBeNull();
    expect(parseSignedEuros("-20")).toBe(-2000);
    expect(parseSignedEuros("--20")).toBeNull();
    expect(parseQuantity("1,5")).toBe(1.5);
    expect(parseQuantity("0")).toBeNull();
  });
  it("refuse un prix barré plus bas que le prix", () => {
    const product = {
      name: "Pneu", brand: "", reference: "", description: "", condition: "NEUF", priceCents: "50", beforeCents: "40",
      stock: "1", published: true, categoryId: "x", width: "", height: "", diameter: "", loadSpeed: "", season: "",
      labelFuel: "", labelWet: "", labelNoise: "", labelNoiseDb: "", labelSnow: false, eprelId: "",
    };
    expect(productSchema.safeParse(product).success).toBe(false);
    expect(productSchema.safeParse({ ...product, beforeCents: "60" }).success).toBe(true);
  });
  it("écrit une plaque toujours de la même façon", () => {
    const plates = (plate: string) => [
      appointmentSchema.shape.plate.parse(plate),
      manualAppointmentSchema.shape.plate.parse(plate),
      invoiceSchema.shape.plate.parse(plate),
    ];
    for (const plate of ["ab123cd", "AB 123 CD", " ab-123-cd "]) {
      expect(plates(plate), plate).toEqual(["AB-123-CD", "AB-123-CD", "AB-123-CD"]);
    }
    expect(plates("1234 ab 78")[0]).toBe("1234 AB 78");
    expect(plates("")[0]).toBe("");
  });
  it("une coupure réseau devient un message", async () => {
    expect(await attempt(() => Promise.reject(new TypeError("Failed to fetch")))).toMatchObject({ ok: false });
    expect(await attempt(async () => "ok")).toBe("ok");
  });
});

describe("panier", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("s'arrête à trente articles différents, la limite d'une réservation", () => {
    let saved = JSON.stringify(Array.from({ length: 33 }, (_, index) => ({ id: `vieux-${index}`, quantity: 1 })));
    vi.stubGlobal("localStorage", { getItem: () => saved, setItem: (_: string, value: string) => (saved = value) });
    addToCart("vieux-0", 1, 10);
    expect(JSON.parse(saved)).toHaveLength(30);
    addToCart("nouveau", 1, 10);
    const lines = JSON.parse(saved) as { id: string; quantity: number }[];
    expect(lines).toHaveLength(30);
    expect(lines.some(({ id }) => id === "nouveau")).toBe(false);
    expect(lines[0]).toEqual({ id: "vieux-0", quantity: 2 });
  });
});

describe("heure de Paris", () => {
  afterEach(() => vi.useRealTimers());
  it("n'accepte qu'un créneau bien écrit, et pas d'adresse web à la place du nom", () => {
    const asks = (more: object) =>
      appointmentSchema.safeParse({
        site: "PROLUXE", name: "Zoé", phone: "0639981234", email: "", message: "", service: SERVICES.PROLUXE[0], plate: "", insurer: "",
        slot: "", loanWanted: false, byWriting: false, ...more,
      }).success;
    expect([asks({}), asks({ slot: "2027-01-12T10:30" }), asks({ name: "J.-P. d'Arc Martin" })]).toEqual([true, true, true]);
    expect([asks({ slot: "demain" }), asks({ byWriting: true }), asks({ name: "Gagnez http://x.test" }), asks({ name: "Allez sur gain.com" })]).toEqual([false, false, false, false]);
  });
  it("fait l'aller-retour été comme hiver", () => {
    expect(fromParisInput("2026-07-14T09:30")!.toISOString()).toBe("2026-07-14T07:30:00.000Z");
    expect(fromParisInput("2026-12-26T09:30")!.toISOString()).toBe("2026-12-26T08:30:00.000Z");
    for (const value of ["2026-03-29T03:30", "2026-10-25T01:30", "2026-10-25T12:00"]) {
      expect(toParisInput(fromParisInput(value)!)).toBe(value);
    }
    expect(fromParisInput("n'importe quoi")).toBeNull();
  });
  it("borne le jour et la semaine à minuit de Paris", () => {
    const now = new Date("2026-12-31T23:30:00Z"); // Déjà le 1er janvier à Paris.
    expect(toParisInput(parisBounds(now).dayStart)).toBe("2027-01-01T00:00");
    const week = weekOf("2027-01-01", now);
    expect(week.days[0]).toBe("2026-12-28");
    expect(week.today).toBe("2027-01-01");
    expect(weekOf("2026-02-31", now).days).toEqual(week.days);
    expect(weekOf("abc", now).days).toEqual(week.days);
  });
});

describe("coordonnées données", () => {
  it("ne signale que ce qui diffère de la fiche", () => {
    const customer = { name: "Lucas Petit", email: "a@exemple.test" };
    expect(newContact({ contactName: "lucas petit", contactEmail: "A@exemple.test", customer })).toEqual([]);
    expect(newContact({ contactName: "", contactEmail: "", customer })).toEqual([]);
    expect(newContact({ contactName: "Lucas Petit", contactEmail: "b@exemple.test", customer })).toEqual(["b@exemple.test"]);
  });
});

describe("calendrier", () => {
  const slot = (time: string, durationMin: number) => ({ at: `2026-12-22T${time}`, durationMin });
  it("place les voitures qui se chevauchent côte à côte", () => {
    const placed = placeDay([slot("10:00", 120), slot("11:00", 60), slot("12:00", 60), slot("15:00", 30)]);
    expect(placed.map(({ column, columns }) => [column, columns])).toEqual([[0, 2], [1, 2], [0, 1], [0, 1]]);
  });
  it("gère trois voitures en même temps", () => {
    const placed = placeDay([slot("10:00", 60), slot("10:00", 60), slot("10:00", 60)]);
    expect(placed.map(({ column }) => column)).toEqual([0, 1, 2]);
    expect(placed.every(({ columns }) => columns === 3)).toBe(true);
  });
});

describe("factures", () => {
  it("tombe toujours juste au centime", () => {
    for (let cents = 1; cents < 3000; cents += 7) {
      const { netCents, vatCents, totalCents } = invoiceTotals([{ quantity: 3, unitCents: cents }], false);
      expect(netCents + vatCents).toBe(totalCents);
      expect(Math.abs(vatCents - netCents * 0.2)).toBeLessThanOrEqual(1);
    }
    expect(invoiceTotals([{ quantity: 1, unitCents: 12000 }, { quantity: 1, unitCents: -2000 }], false)).toEqual({
      totalCents: 10000, netCents: 8333, vatCents: 1667,
    });
    expect(invoiceTotals([{ quantity: 1.5, unitCents: 6000 }], true).vatCents).toBe(0);
    expect(netUnit(12000, false)).toBe(10000);
  });
  it("arrondit au centime le plus proche malgré les décimales binaires", () => {
    expect(lineTotal({ quantity: 1.15, unitCents: 50 })).toBe(58);
    expect(lineTotal({ quantity: 1.15, unitCents: -50 })).toBe(-58);
  });
  it("un avoir est l'exact opposé de sa facture", () => {
    for (const quantity of [1, 1.5, 2.25, 0.35]) {
      for (let cents = 1; cents < 400; cents++) {
        const plus = invoiceTotals([{ quantity, unitCents: cents }], false);
        const minus = invoiceTotals([{ quantity, unitCents: -cents }], false);
        expect(minus.totalCents + plus.totalCents).toBe(0);
        expect(minus.netCents + plus.netCents).toBe(0);
        expect(minus.vatCents + plus.vatCents).toBe(0);
      }
    }
  });
  it("contrôle le SIREN et calcule la TVA", () => {
    expect(isSiren("949970891")).toBe(true);
    expect(isSiren("108218264")).toBe(true);
    expect(isSiren("949970892")).toBe(false);
    expect(vatNumberOf("732829320")).toBe("FR44732829320");
  });
});

describe("CSV", () => {
  it("relit ses propres exports à l'identique", () => {
    expect(parseCsv(toCsv([["n", "p"], ["-20 %", "+33612345678"], ["l'huile", "'ok"]]))[1]).toEqual(["-20 %", "+33612345678"]);
    expect(parseCsv("a;b\nl'huile;'ok")[1]).toEqual(["l'huile", "'ok"]);
  });
  it("ne prévoit de changer que les colonnes présentes", () => {
    const [row] = readProductCsv("Nom;Référence;Rayon;Prix\nPneu A;R1;Pneus;59,90").rows;
    expect(row.update).toEqual({ name: "Pneu A", priceCents: 5990 });
    const [blank] = readProductCsv("Nom;Référence;Rayon;Prix;Stock;Marque\nPneu A;R1;Pneus;59,90;;").rows;
    expect(blank.update).toEqual({ name: "Pneu A", priceCents: 5990, brand: "" });
  });
  it("lit guillemets, retours à la ligne et séparateurs", () => {
    expect(parseCsv('\uFEFFnom;prix\r\n"Pneu; ""été""\nlarge";89,90\r\n')).toEqual([
      ["nom", "prix"], ['Pneu; "été"\nlarge', "89,90"],
    ]);
    expect(parseCsv("a,b\n1,2")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("neutralise les formules", () => {
    expect(toCsv([["=1+1", "+33", "ok", 3]])).toBe("\uFEFF\"'=1+1\";\"'+33\";\"ok\";\"3\"");
  });
  it("signale les lignes fausses sans perdre les bonnes", () => {
    const { rows, errors } = readProductCsv(
      "Nom;Référence;Rayon;Prix;Saison\nPneu A;R1;Pneus;59,90;Été\nPneu B;R1;Pneus;60;\nPneu C;R3;Pneus;gratuit;\nPneu D;R4;Pneus;70;lune",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ priceCents: 5990, season: "ETE", reference: "R1" });
    expect(errors).toHaveLength(3);
  });
});

describe("fiches fournisseur", () => {
  it("comprend les écritures de prix", () => {
    expect(readPrice("1 234,50 €")).toBe(123450);
    expect(readPrice("1,234.50")).toBe(123450);
    expect(readPrice("1.234")).toBe(123400);
    expect(readPrice("89.9000")).toBe(8990);
    expect(readPrice(89.9)).toBe(8990);
    expect(readPrice("")).toBeNull();
  });
  it("retire tout balisage", () => {
    const text = htmlToText("<script>alert(1)</script><p>Disque &amp; plaquettes</p><ul><li>Avant</li><li>Arri&egrave;re</li></ul>");
    expect(text).toBe("Disque & plaquettes\n\n- Avant\n- Arrière");
  });
  it("lit Shopify, WooCommerce et CSV", () => {
    const shopify = fromShopify(
      { products: [{ title: "Disque", vendor: "Bosch", body_html: "<p>Ventilé</p>", images: [{ src: "https://cdn.example/a.jpg" }],
        variants: [{ id: 1, title: "Avant", sku: "D1", price: "42.90", available: true }, { id: 2, title: "Arrière", sku: "D2", price: "39.00", available: false }] }] },
      base,
    );
    expect(shopify).toHaveLength(2);
    expect(shopify[1]).toMatchObject({ name: "Disque, Arrière", reference: "D2", priceCents: 3900, inStock: false });
    expect(shopify[0].imageUrl).toBe("https://cdn.example/a.jpg");
    expect(fromWooCommerce([{ id: 9, name: "Filtre", sku: "F", prices: { price: "1250", currency_minor_unit: 2 }, images: [{ src: "/f.jpg" }] }], base)[0])
      .toMatchObject({ priceCents: 1250, imageUrl: "https://fournisseur.example/f.jpg" });
    expect(fromCsv("Désignation;Réf;Prix HT;Photo\nBougie;B1;4,20;http://x.example/b.jpg", base)[0])
      .toMatchObject({ name: "Bougie", reference: "B1", priceCents: 420, imageUrl: "" });
    expect(fromShopify({ products: "non" }, base)).toEqual([]);
    expect(fromWooCommerce(null, base)).toEqual([]);
  });
  it("retient un prix hors taxe et ajoute la TVA au prix conseillé", () => {
    const read = (column: string) => fromCsv(`Nom;Ref;${column}\nBougie;B1;10`, base)[0];
    expect(read("Prix HT")).toMatchObject({ priceCents: 1000, priceIsNet: true });
    expect(read("PU HT").priceIsNet).toBe(true);
    for (const column of ["Prix TTC", "Prix"]) expect(read(column).priceIsNet, column).toBe(false);
    expect(salePrice(read("Prix HT"), 30)).toBe(1560);
    expect(salePrice(read("Prix TTC"), 30)).toBe(1300);
  });
  it("lit une fiche produit isolée et refuse une page quelconque", () => {
    const page = `<script type="application/ld+json">{"@graph":[{"@type":"Product","name":"Alternateur","brand":{"name":"Valeo"},"sku":"ALT","image":["/alt.jpg"],"description":"140 A","offers":{"price":"189.00","availability":"https://schema.org/InStock"}}]}</script>`;
    expect(fromProductPage(page, base)).toMatchObject({ name: "Alternateur", brand: "Valeo", reference: "ALT", priceCents: 18900, inStock: true });
    expect(fromProductPage(`<meta property="og:title" content="Blog">`, base)).toBeNull();
    expect(fromProductPage(`<script type="application/ld+json">{cassé</script>`, base)).toBeNull();
  });
});

describe("lecture d'un site externe", () => {
  it("bloque les adresses internes", async () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
      "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::", "non"]) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
    expect(isPublicAddress("1.1.1.1")).toBe(true);
    expect(isPublicAddress("2606:4700:4700::1111")).toBe(true);
    for (const url of ["http://example.com", "https://127.0.0.1", "https://2130706433", "https://0x7f.1", "https://[::1]/",
      "https://localhost", "https://a:b@example.com", "https://example.com:8443", "file:///etc/passwd", "ftp://example.com"]) {
      expect(() => parsePublicUrl(url), url).toThrow();
    }
    // Un nom public qui pointe vers la machine locale.
    await expect(safeFetch("https://localtest.me/")).rejects.toThrow(/site public|ne répond pas/);
  });
});
