import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { BarcodeDetector, prepareZXingModule, ZXING_WASM_SHA256 } from "barcode-detector/ponyfill";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ requireAdmin: async () => ({ id: "atelier" }) }));
/** Le garage ouvert dans le navigateur. */
const garage = vi.hoisted(() => ({ open: "CENTRALE" as "CENTRALE" | "PIECES" }));
vi.mock("@/lib/admin/garage", () => ({ readGarage: async () => garage.open }));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), revalidatePath: () => {}, revalidateTag: () => {} }));

import { addCabinet, addPart, deleteCabinet, linkBarcode, moveOne, openPart, placePart, scan } from "@/app/actions/admin-storage";
import { saveProduct } from "@/app/actions/admin";
import { digitsCell, parseCsv, toCsv } from "@/lib/csv";
import { importProducts, previewProducts } from "@/lib/import-products";
import { ean13Modules, isProductBarcode, readCode, spotBarcode, spotNumber } from "@/lib/barcode";
import { db } from "@/lib/db";
import { readProductCsv } from "@/lib/product-import";

const BOSCH = "4047024732520";
const WASM = "public/lecteur/zxing_reader.wasm";
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.append(name, value);
  return data;
};

describe("codes-barres", () => {
  it("lit le même code depuis une douchette américaine, un code à douze chiffres ou une saisie espacée", () => {
    expect(readCode("'à'èà\"'è\"é(éà")).toBe("4047034732520");
    expect(readCode("036000291452\r")).toBe("0036000291452");
    expect(readCode(" 4 047024 732520 ")).toBe(BOSCH);
    expect(readCode("OC 90")).toBe("OC 90");
  });
  it("refuse un code mal recopié", () => {
    expect(isProductBarcode(BOSCH)).toBe(true);
    expect(isProductBarcode("4047024732521")).toBe(false);
    expect(isProductBarcode("")).toBe(false);
  });
  it("donne à chaque étagère un code relu à l'identique, jamais confondu avec une boîte", () => {
    for (const number of [1, 42, 2_147_483_647]) expect(spotNumber(spotBarcode(number))).toBe(number);
    expect(spotNumber(BOSCH)).toBeNull();
    expect(spotNumber("2999999999997")).toBeNull();
  });
  it("sert le lecteur de la version installée, et il lit les étiquettes imprimées", async () => {
    const wasm = readFileSync(WASM);
    expect(createHash("sha256").update(wasm).digest("hex")).toBe(ZXING_WASM_SHA256);
    vi.stubGlobal("ImageData", class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
    vi.stubGlobal("DOMRectReadOnly", class {});
    prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer } });
    const detector = new BarcodeDetector({ formats: ["ean_13"] });
    for (const code of [...Array.from({ length: 10 }, (_, digit) => spotBarcode(digit * 1_234_567)), BOSCH, "0036000291452"]) {
      const row = [..."0".repeat(11), ...ean13Modules(code), ..."0".repeat(11)].flatMap((bit) => Array(3).fill(bit === "1" ? 0 : 255));
      const pixels = new Uint8ClampedArray(row.length * 60 * 4);
      for (let index = 0; index < pixels.length; index++) pixels[index] = index % 4 === 3 ? 255 : row[Math.floor(index / 4) % row.length];
      expect((await detector.detect(new ImageData(pixels, row.length, 60))).map(({ rawValue }) => rawValue)).toEqual([code]);
    }
  });
});

describe("liste importée", () => {
  const head = "Nom;Référence;Rayon;Prix";
  it("prend les codes-barres, refuse ceux qu'Excel a abîmés et les doublons", () => {
    const { rows, errors } = readProductCsv(`${head};Code-barres\nFiltre A;R1;Filtres;5;${BOSCH}\nFiltre B;R2;Filtres;5;4,04702E+12\nFiltre C;R3;Filtres;5;${BOSCH}\nFiltre D;R4;Filtres;5;`);
    expect(rows.map((row) => row.barcode)).toEqual([BOSCH, null]);
    expect(errors[0]).toContain("format Texte");
    expect(errors[1]).toContain("en double");
  });
  it("une case vide n'efface pas un code scanné depuis l'export", () => {
    expect(readProductCsv(`${head};Code barres\nFiltre A;R1;Filtres;5;`).rows[0].update).not.toHaveProperty("barcode");
  });
  it("relit le code de son propre export, zéro de tête compris", () => {
    expect(parseCsv(toCsv([["code"], [digitsCell("0036000291452")], [digitsCell("")], ["fin"]]))).toEqual([["code"], ["0036000291452"], ["fin"]]);
  });
  it("sans la colonne, ne touche pas aux codes déjà scannés", () => {
    expect(readProductCsv(`${head}\nFiltre A;R1;Filtres;5`).rows[0].update).not.toHaveProperty("barcode");
  });
});

describe("rangement", () => {
  let categoryId = "";
  const part = (data: object = {}) =>
    db.product.create({ data: { slug: crypto.randomUUID(), name: "Filtre à huile", brand: "Mahle", reference: "OC 90", priceCents: 900, stock: 2, categoryId, ...data } });
  const spotAt = (cabinet: string, shelf: number) => db.storageSpot.findUniqueOrThrow({ where: { site_cabinet_shelf: { site: garage.open, cabinet, shelf } } });

  beforeEach(async () => {
    await db.product.deleteMany();
    await db.storageSpot.deleteMany();
    categoryId = (await db.category.upsert({ where: { slug: "filtres" }, update: {}, create: { name: "Filtres", slug: "filtres" } })).id;
    await addCabinet(form({ site: garage.open, cabinet: "a", shelves: "3" }));
  });
  afterAll(async () => {
    await db.product.deleteMany();
    await db.storageSpot.deleteMany();
    await db.category.deleteMany({ where: { slug: "filtres" } });
    await db.$disconnect();
  });

  it("agrandit une armoire sans changer les étiquettes déjà collées", async () => {
    const before = (await spotAt("A", 1)).number;
    expect(await addCabinet(form({ site: garage.open, cabinet: "A", shelves: "5" }))).toMatchObject({ ok: true, message: expect.stringContaining("2 étagères") });
    expect((await spotAt("A", 1)).number).toBe(before);
    expect((await addCabinet(form({ site: garage.open, cabinet: "A", shelves: "5" }))).ok).toBe(false);
    for (const cabinet of ["A1", "", "É"]) expect((await addCabinet(form({ site: garage.open, cabinet, shelves: "2" }))).errors).toHaveProperty("cabinet");
    expect((await addCabinet(form({ site: garage.open, cabinet: "B", shelves: "41" }))).errors).toHaveProperty("shelves");
  });

  it("retrouve une pièce par son code, sa référence écrite autrement ou ses mots, avec sa place", async () => {
    const { id } = await part({ barcode: BOSCH });
    const { id: spotId, number } = await spotAt("A", 2);
    expect(await placePart(id, spotId, null)).toMatchObject({ ok: true, message: "Rangée en A2" });
    for (const typed of [BOSCH, "oc90", "OC-90", "o c 90"]) {
      expect(await scan(typed, false), typed).toMatchObject({ kind: "part", part: { id, spot: { cabinet: "A", shelf: 2 } } });
    }
    expect(await scan("huile mahle", false)).toMatchObject({ kind: "parts", parts: [{ id }] });
    for (const typed of [spotBarcode(number), "a2", "A 2"]) expect(await scan(typed, false), typed).toMatchObject({ kind: "spot", parts: [{ id }] });
  });

  it("chaque garage a son armoire A, et n'y range pas l'article de l'autre", async () => {
    const { id } = await part();
    garage.open = "PIECES";
    try {
      expect(await addCabinet(form({ site: garage.open, cabinet: "A", shelves: "2" }))).toMatchObject({ ok: true });
      const { id: theirs } = await spotAt("A", 1);
      expect(await placePart(id, theirs, null)).toMatchObject({ ok: false, message: expect.stringContaining("Pièces") });
      expect(await scan("a1", false)).toMatchObject({ kind: "spot", spot: { id: theirs } });
      expect(await scan("huile mahle", false)).toMatchObject({ kind: "unknown" });
      await deleteCabinet(garage.open, "A");
      expect(await db.storageSpot.count({ where: { cabinet: "A" } })).toBe(3);
    } finally {
      garage.open = "CENTRALE";
    }
  });

  it("une référence passe avant une étagère du même nom, sauf quand une pièce attend sa place", async () => {
    const { id } = await part({ reference: "A2" });
    expect(await scan("A2", false)).toMatchObject({ kind: "part", part: { id } });
    expect(await scan("A2", true)).toMatchObject({ kind: "spot", spot: { cabinet: "A", shelf: 2 } });
  });

  it("propose les pièces de deux marques qui portent la même référence", async () => {
    await part({ reference: "W 712" });
    await part({ reference: "W712", brand: "Autre" });
    expect(await scan("w-712", false)).toMatchObject({ kind: "parts", parts: [{}, {}] });
  });

  it("garde une référence de douze chiffres trouvable", async () => {
    const { id } = await part({ reference: "036000291452" });
    expect(await scan("036000291452", false)).toMatchObject({ kind: "part", part: { id } });
  });

  it("ne prend pas un signe de recherche pour une pièce", async () => {
    await part();
    for (const typed of ["%%", "__", "\\\\"]) expect(await scan(typed, false), typed).toMatchObject({ kind: "unknown" });
    expect(await scan(" ", false)).toMatchObject({ kind: "nothing" });
    expect(await scan(spotBarcode(999_999), false)).toMatchObject({ kind: "nothing" });
  });

  it("retient un code inconnu, une seule fois et sur une seule pièce", async () => {
    const { id } = await part();
    expect(await scan(BOSCH, false)).toMatchObject({ kind: "unknown", isBarcode: true });
    expect(await linkBarcode(id, BOSCH)).toMatchObject({ ok: true, part: { barcode: BOSCH } });
    expect((await linkBarcode(id, "0036000291452")).message).toContain("déjà un autre");
    const other = await part({ reference: "Z1" });
    expect((await linkBarcode(other.id, BOSCH)).message).toContain("autre pièce");
  });

  it("refuse de déplacer une pièce que quelqu'un vient de ranger ailleurs", async () => {
    const { id } = await part();
    const [first, second] = [await spotAt("A", 1), await spotAt("A", 2)];
    const results = await Promise.all([placePart(id, first.id, null), placePart(id, second.id, null)]);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
  });

  it("ne descend jamais sous zéro, même à deux", async () => {
    const { id } = await part({ stock: 1 });
    const results = await Promise.all([moveOne(id, -1, 1), moveOne(id, -1, 1)]);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect((await db.product.findUniqueOrThrow({ where: { id } })).stock).toBe(0);
  });

  it("ajoute une pièce hors boutique, sans prix, et refuse une référence prise", async () => {
    const values = { name: "Filtre à air", brand: "", reference: "C 1", barcode: BOSCH, stock: "4", categoryId };
    const added = await addPart(form(values));
    expect(added).toMatchObject({ ok: true, part: { barcode: BOSCH, stock: 4, published: false, spot: null } });
    expect((await addPart(form({ ...values, barcode: "" }))).errors).toHaveProperty("reference");
    expect((await addPart(form({ ...values, reference: "C 2" }))).ok).toBe(false);
    expect((await addPart(form({ ...values, reference: "", barcode: "" }))).errors).toHaveProperty("reference");
    expect((await addPart(form({ ...values, reference: "C 3", barcode: "", categoryId: "faux" }))).errors).toHaveProperty("categoryId");
  });

  it("recommencer après une réponse perdue ne range ni ne compte deux fois", async () => {
    const { id } = await part();
    const [first, second] = [await spotAt("A", 1), await spotAt("A", 2)];
    await placePart(id, first.id, null);
    expect(await placePart(id, first.id, null)).toMatchObject({ ok: true, part: { spot: { shelf: 1 } } });
    expect(await placePart(id, second.id, null)).toMatchObject({ ok: false, part: { spot: { shelf: 1 } } });
    expect(await moveOne(id, -1, 2)).toMatchObject({ ok: true, part: { stock: 1 } });
    expect(await moveOne(id, -1, 2)).toMatchObject({ ok: false, part: { stock: 1 } });
    expect(await openPart(id)).toMatchObject({ ok: true, part: { stock: 1, spot: { shelf: 1 } } });
  });

  it("une fiche restée ouverte n'efface pas le code scanné, et se corrige sans prix hors boutique", async () => {
    const { id } = await part({ priceCents: 0, published: false });
    const sheet = { id, name: "Filtre corrigé", brand: "Mahle", reference: "OC 90", barcode: "", barcodeSeen: "", condition: "NEUF", priceCents: "", stock: "2", stockSeen: "2", categoryId, published: "non" };
    await linkBarcode(id, BOSCH);
    expect(await saveProduct(form(sheet))).toMatchObject({ ok: true });
    expect(await db.product.findUniqueOrThrow({ where: { id } })).toMatchObject({ name: "Filtre corrigé", barcode: BOSCH, priceCents: 0, published: false });
    expect((await saveProduct(form({ ...sheet, published: "oui" }))).errors).toHaveProperty("priceCents");
    expect((await saveProduct(form({ ...sheet, priceCents: "abc" }))).errors?.priceCents).toContain("Prix invalide");
    expect(await saveProduct(form({ ...sheet, barcodeSeen: BOSCH }))).toMatchObject({ ok: true });
    expect((await db.product.findUniqueOrThrow({ where: { id } })).barcode).toBeNull();
  });

  it("une ligne dont le code est déjà pris est nommée, les autres passent", async () => {
    await part({ reference: "OC90", barcode: BOSCH });
    const csv = `Nom;Référence;Rayon;Prix;Code barres\nFiltre X;OC 91;Filtres;5;${BOSCH}\nFiltre Y;R2;Filtres;6;`;
    const preview = await previewProducts(csv);
    expect(preview).toMatchObject({ ready: 1, errors: [expect.stringContaining("OC90")] });
    expect(await importProducts(csv, preview.seen)).toEqual({ total: 1, updated: 0, skipped: 1 });
  });

  it("cherche aussi une référence de huit chiffres par morceau", async () => {
    const { id } = await part({ reference: "X40470247B" });
    expect(await scan("40470247", false)).toMatchObject({ kind: "parts", parts: [{ id }] });
  });

  it("retirer une armoire garde les pièces", async () => {
    const { id } = await part();
    await placePart(id, (await spotAt("A", 1)).id, null);
    await deleteCabinet(garage.open, "A");
    expect(await db.product.findUniqueOrThrow({ where: { id } })).toMatchObject({ spotId: null });
  });
});
