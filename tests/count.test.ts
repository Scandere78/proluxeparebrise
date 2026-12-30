import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ requireAdmin: async () => ({ id: "atelier" }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: (read: unknown) => read }));

import { countPart, dropCounted, joinPart, namePart, publishReady } from "@/app/actions/admin-count";
import { moveOne } from "@/app/actions/admin-storage";
import { setCategoryShop } from "@/app/actions/admin";
import { spotBarcode } from "@/lib/barcode";
import { getProduct } from "@/lib/catalog";
import { db } from "@/lib/db";
import { importProducts, previewProducts } from "@/lib/import-products";
import { toParisInput } from "@/lib/paris-time";
import { UNNAMED } from "@/lib/unnamed";

const BOSCH = "4047024732520";
const MANN = "4011558714604";
const hint = { name: "Filtre à huile", brand: "Mann", reference: "W 962/15" };
let a1 = "";
let a2 = "";
let filters = "";

async function clean() {
  await db.product.deleteMany({ where: { slug: { startsWith: "piece-" } } });
  await db.product.deleteMany({ where: { OR: [{ barcode: { in: [BOSCH, MANN] } }, { reference: { in: ["W 962/15", "W962/15", "OC 90", "OC-90"] } }] } });
  await db.storageSpot.deleteMany({ where: { cabinet: "COMPTE" } });
  await db.category.deleteMany({ where: { slug: "filtres-compte", products: { none: {} } } });
}
beforeEach(async () => {
  await clean();
  a1 = (await db.storageSpot.create({ data: { cabinet: "COMPTE", shelf: 1 } })).id;
  a2 = (await db.storageSpot.create({ data: { cabinet: "COMPTE", shelf: 2 } })).id;
  filters = (await db.category.upsert({ where: { slug: "filtres-compte" }, update: {}, create: { slug: "filtres-compte", name: "Filtres", site: "PIECES" } })).id;
});
afterAll(clean);

const scan = (spotId: string, code: string, quantity: number, id: string = crypto.randomUUID()) => countPart(spotId, code, { id, quantity, day });
const day = toParisInput(new Date()).slice(0, 10);
const yesterday = toParisInput(new Date(Date.now() - 86_400_000)).slice(0, 10);
const listed = (data: object = {}) =>
  db.product.create({ data: { slug: "piece-listee", name: "Filtre", reference: "W962/15", priceCents: 1500, stock: 4, categoryId: filters, ...data } });

describe("compter une étagère", () => {
  it("garde une boîte inconnue avec sa place, hors boutique", async () => {
    expect(await scan(a1, BOSCH, 1)).toMatchObject({ kind: "here", part: { name: UNNAMED, barcode: BOSCH, stock: 1, published: false, spot: { id: a1 } } });
  });
  it("chez les pneus, une étiquette inconnue va dans le rayon des pneus à classer", async () => {
    const { id } = await db.storageSpot.create({ data: { site: "CENTRALE", cabinet: "COMPTE", shelf: 1 } });
    await scan(id, BOSCH, 1);
    expect(await db.product.findUnique({ where: { barcode: BOSCH }, select: { category: { select: { slug: true, site: true } } } })).toEqual({ category: { slug: "pneus-a-classer", site: "CENTRALE" } });
    expect(await scan(a1, BOSCH, 1)).toMatchObject({ kind: "refused" });
  });
  it("deux photos de la même étagère voient les mêmes boîtes", async () => {
    const seen = (quantity: number) => countPart(a1, BOSCH, { id: crypto.randomUUID(), quantity, day, photo: true });
    await seen(3);
    expect(await seen(3)).toMatchObject({ part: { stock: 3 }, counted: 3 });
    expect(await seen(4)).toMatchObject({ part: { stock: 4 }, counted: 4 });
    expect(await scan(a1, BOSCH, 1)).toMatchObject({ part: { stock: 5 }, counted: 5 });
  });
  it("ne réunit jamais deux fiches de garages différents", async () => {
    const tyres = await db.category.upsert({ where: { slug: "pneus-compte" }, update: {}, create: { slug: "pneus-compte", name: "Pneus du compte", site: "CENTRALE" } });
    const { id: twinId } = await listed({ reference: "OC 90", categoryId: tyres.id });
    const { part } = (await scan(a1, BOSCH, 1)) as { part: { id: string } };
    expect((await namePart(part.id, { ...hint, reference: "OC 90" })).twin).toBeNull();
    expect(await joinPart(part.id, twinId)).toMatchObject({ ok: false });
    await db.product.deleteMany({ where: { id: twinId } });
    await db.category.delete({ where: { id: tyres.id } });
  });
  it("ne compte pas deux fois un envoi répété après une coupure", async () => {
    const id = crypto.randomUUID();
    await scan(a1, BOSCH, 2, id);
    expect(await scan(a1, BOSCH, 2, id)).toMatchObject({ part: { stock: 2 } });
    expect(await scan(a1, BOSCH, 1)).toMatchObject({ part: { stock: 3 } });
  });
  it("additionne deux téléphones sur la même étagère, dans une seule fiche", async () => {
    await Promise.all([scan(a1, BOSCH, 3), scan(a1, BOSCH, 2)]);
    expect(await db.product.findMany({ where: { barcode: BOSCH } })).toMatchObject([{ stock: 5 }]);
  });
  it("additionne le code-barres et la référence de la même pièce", async () => {
    await listed({ barcode: MANN, stock: 0 });
    await scan(a1, MANN, 3);
    expect(await scan(a1, "W 962/15", 1)).toMatchObject({ part: { stock: 4 }, counted: 4 });
  });
  it("les premières boîtes confirment le stock connu, les suivantes s'ajoutent", async () => {
    await listed({ barcode: MANN });
    expect(await scan(a1, MANN, 3)).toMatchObject({ part: { stock: 4 }, counted: 3 });
    expect(await scan(a1, MANN, 3)).toMatchObject({ part: { stock: 6 }, counted: 6 });
  });
  it("une vente entre deux scans reste vendue", async () => {
    await scan(a1, BOSCH, 5);
    await db.product.update({ where: { barcode: BOSCH }, data: { stock: { decrement: 3 } } });
    expect(await scan(a1, BOSCH, 1)).toMatchObject({ part: { stock: 3 } });
  });
  it("recompter le lendemain ne double rien", async () => {
    await scan(a1, BOSCH, 5);
    await db.product.update({ where: { barcode: BOSCH }, data: { countedOn: "2026-01-01" } });
    expect(await scan(a1, BOSCH, 2)).toMatchObject({ part: { stock: 5 }, counted: 2 });
  });
  it("une quantité corrigée à la main sert de nouveau départ", async () => {
    await listed({ barcode: MANN });
    const { part } = (await scan(a1, MANN, 1)) as { part: { id: string } };
    await moveOne(part.id, -1, 4);
    expect(await scan(a1, MANN, 2)).toMatchObject({ part: { stock: 3 } });
    expect(await scan(a1, MANN, 1)).toMatchObject({ part: { stock: 4 } });
  });
  it("une boîte retirée une fois tout compté laisse les suivantes s'ajouter", async () => {
    await listed({ barcode: MANN });
    const { part } = (await scan(a1, MANN, 4)) as { part: { id: string } };
    await moveOne(part.id, -1, 4);
    expect(await scan(a1, MANN, 1)).toMatchObject({ part: { stock: 4 } });
  });
  it("des boîtes scannées hier sans réseau s'ajoutent au compte d'hier", async () => {
    await countPart(a1, BOSCH, { id: crypto.randomUUID(), quantity: 3, day: yesterday });
    expect(await countPart(a1, BOSCH, { id: crypto.randomUUID(), quantity: 4, day: yesterday })).toMatchObject({ part: { stock: 7 } });
  });
  it("continue de compter après avoir réuni deux étagères", async () => {
    const twin = await listed({ spotId: a1 });
    const { part } = (await scan(a2, BOSCH, 3)) as { part: { id: string } };
    expect(await joinPart(part.id, twin.id)).toMatchObject({ part: { stock: 7 } });
    expect(await scan(a2, BOSCH, 5)).toMatchObject({ part: { stock: 12 } });
  });
  it("refuse une référence portée par plusieurs fiches au lieu de bloquer la file", async () => {
    await listed({ reference: "OC 90" });
    await db.product.create({ data: { slug: "piece-jumelle", name: "Filtre", reference: "OC-90", priceCents: 0, categoryId: filters } });
    expect(await scan(a1, "OC90", 1)).toMatchObject({ kind: "refused" });
    expect(await scan(a1, "OC 90", 1)).toMatchObject({ kind: "here" });
  });
  it("range une pièce connue sans baisser son stock", async () => {
    await listed({ barcode: MANN });
    expect(await scan(a1, MANN, 1)).toMatchObject({ kind: "here", part: { stock: 4, spot: { id: a1 } } });
  });
  it("ne déplace pas seule une pièce rangée ailleurs", async () => {
    await scan(a1, BOSCH, 2);
    expect(await scan(a2, BOSCH, 1)).toMatchObject({ kind: "elsewhere", part: { stock: 2, spot: { id: a1 } } });
  });
  it("refuse une étiquette d'étagère et un code vide", async () => {
    expect(await scan(a1, spotBarcode(12), 1)).toMatchObject({ kind: "refused" });
    expect(await scan(a1, "  ", 1)).toMatchObject({ kind: "refused" });
  });
});

describe("nommer", () => {
  const scanned = async () => ((await scan(a1, MANN, 3)) as { part: { id: string } }).part.id;

  it("remplit le nom trouvé, jamais par-dessus un nom écrit à la main", async () => {
    const id = await scanned();
    expect(await namePart(id, hint)).toMatchObject({ part: { name: "Filtre à huile", reference: "W 962/15" }, twin: null });
    expect(await namePart(id, { ...hint, name: "Autre" })).toMatchObject({ part: { name: "Filtre à huile" } });
  });
  it("réunit la boîte avec la fiche qui portait déjà la référence", async () => {
    const known = await listed();
    const id = await scanned();
    const { twin } = await namePart(id, hint);
    expect(twin?.id).toBe(known.id);
    expect(await joinPart(id, known.id)).toMatchObject({ ok: true, part: { id: known.id, barcode: MANN, stock: 4, priceCents: 1500, spot: { id: a1 } } });
    expect(await db.product.count({ where: { id } })).toBe(0);
  });
  it("réunit deux étagères sans perdre de boîte", async () => {
    const known = await listed({ spotId: a2 });
    expect(await joinPart(await scanned(), known.id)).toMatchObject({ ok: true, part: { stock: 7 } });
  });
  it("n'efface pas une fiche qui a un prix", async () => {
    const { id } = await listed({ published: false });
    expect(await dropCounted(id, 4)).toMatchObject({ ok: false });
    const box = await scanned();
    expect(await dropCounted(box, 1)).toMatchObject({ ok: false });
    expect(await dropCounted(box, 3)).toMatchObject({ ok: true });
  });
  it("ne met en vente que ce qui a un nom, un prix et un rayon", async () => {
    const { id } = await listed({ published: false });
    const unnamed = await scanned();
    await db.product.update({ where: { id: unnamed }, data: { priceCents: 900 } });
    expect(await publishReady([id, unnamed])).toMatchObject({ message: "1 pièce en ligne" });
  });
});

describe("liste du client après le scan", () => {
  const list = (stock: number) => `Nom;Marque;Référence;Rayon;Prix;Stock;Code barres\nFiltre à huile;Mann;W 962/15;Filtres compte;17,90;${stock};${MANN}`;

  it("donne nom, prix et référence à la boîte scannée, et garde sa quantité comptée", async () => {
    await scan(a1, MANN, 3);
    const { seen, existing, stockChanges } = await previewProducts(list(9));
    expect({ existing, stockChanges }).toMatchObject({ existing: 1, stockChanges: [{ from: 3, to: 9, shelved: true }] });
    await importProducts(list(9), seen, true);
    expect(await db.product.findUniqueOrThrow({ where: { barcode: MANN } })).toMatchObject({
      name: "Filtre à huile", reference: "W 962/15", priceCents: 1790, stock: 3, spotId: a1, published: true,
    });
  });
  it("la liste l'emporte sur une référence trouvée sur internet", async () => {
    await scan(a1, MANN, 2);
    await db.product.update({ where: { barcode: MANN }, data: { reference: "OC 90" } });
    await importProducts(list(9), (await previewProducts(list(9))).seen, true);
    expect(await db.product.findUniqueOrThrow({ where: { barcode: MANN } })).toMatchObject({ reference: "W 962/15", priceCents: 1790, stock: 2, published: true });
  });
  it.each([[true, 4], [false, 9]])("réunit la boîte scannée et la fiche qui avait la référence (quantité comptée gardée : %s)", async (keep, stock) => {
    const { id } = await listed();
    await scan(a1, MANN, 3);
    await importProducts(list(9), (await previewProducts(list(9))).seen, keep);
    expect(await db.product.findUniqueOrThrow({ where: { barcode: MANN } })).toMatchObject({ id, stock, spotId: a1, priceCents: 1790 });
  });
  it("accepte une ligne sans référence quand elle porte le code-barres", async () => {
    await scan(a1, MANN, 1);
    const csv = `Nom;Rayon;Prix;Code barres\nFiltre;Filtres compte;12;${MANN}`;
    expect(await importProducts(csv, (await previewProducts(csv)).seen)).toEqual({ total: 1, updated: 1, skipped: 0 });
  });
  it("écarte la seconde ligne qui désigne la même pièce", async () => {
    await listed({ barcode: MANN });
    const csv = `Nom;Référence;Rayon;Prix;Code barres\nFiltre;W 962/15;Filtres compte;12;\nAutre;;Filtres compte;13;${MANN}`;
    expect(await previewProducts(csv)).toMatchObject({ ready: 1, errors: [expect.stringContaining("deux lignes")] });
  });
});

describe("boutique des pièces", () => {
  it("un rayon déplacé emmène ses articles dans l'autre boutique", async () => {
    await listed({ published: true });
    expect(await getProduct("PIECES", "piece-listee")).not.toBeNull();
    expect(await setCategoryShop(filters, "CENTRALE")).toMatchObject({ ok: true });
    expect(await getProduct("PIECES", "piece-listee")).toBeNull();
  });
});
