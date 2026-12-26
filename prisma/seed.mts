/**
 * Pose les rayons de départ. Avec SEED_DEMO=1, et seulement sur une base locale,
 * ajoute un atelier fictif en pleine activité pour essayer le site et le back-office.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Issuer } from "../lib/generated/prisma/client";
import { productLabel } from "../lib/format";
import { invoiceTotals } from "../lib/invoice-math";
import { fromParisInput, toParisInput } from "../lib/paris-time";
import { vatNumberOf } from "../lib/siren";

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "";
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

const CATEGORIES = [
  ["Freinage", "freinage"], ["Phares", "phares"], ["Moteur", "moteur"], ["Pneus", "pneus"], ["Jantes", "jantes"],
  ["Batteries", "batteries"], ["Pièces d'occasion", "pieces-d-occasion"], ["Outillage", "outillage"],
];

async function categories() {
  const ids: Record<string, string> = {};
  for (const [position, [name, slug]] of CATEGORIES.entries()) {
    const row = await db.category.upsert({ where: { slug }, update: {}, create: { name, slug, position } });
    ids[slug] = row.id;
  }
  return ids;
}

const DEMO_NOTE = "Client de démonstration";

async function demoProducts(ids: Record<string, string>) {
  const tyre = (name: string, width: number, height: number, diameter: number, loadSpeed: string, season: "ETE" | "HIVER" | "QUATRE_SAISONS", priceCents: number, stock: number, condition: "NEUF" | "OCCASION" = "NEUF") => ({
    name, categoryId: ids.pneus, width, height, diameter, loadSpeed, season, priceCents, stock, condition,
  });
  const part = (name: string, rayon: string, priceCents: number, stock: number, description: string, condition: "NEUF" | "OCCASION" = "NEUF") => ({
    name, categoryId: ids[rayon], priceCents, stock, condition, description,
  });
  const products = [
    tyre("Pneu été Route Confort", 205, 55, 16, "91V", "ETE", 6490, 12),
    tyre("Pneu hiver Alpin", 205, 55, 16, "91H", "HIVER", 7890, 8),
    tyre("Pneu quatre saisons", 195, 65, 15, "91H", "QUATRE_SAISONS", 6990, 16),
    tyre("Pneu été Sport", 225, 45, 17, "94Y", "ETE", 8490, 6),
    tyre("Pneu quatre saisons", 225, 45, 17, "94W", "QUATRE_SAISONS", 9290, 2),
    tyre("Pneu été Citadin", 185, 65, 15, "88T", "ETE", 2500, 4, "OCCASION"),
    part("Jante alliage 17 pouces", "jantes", 11900, 4, "Entraxe 5 x 112, déport 45. Vendue à l'unité, sans cache-moyeu."),
    part("Alternateur 150 A", "moteur", 18900, 2, "Tension 14 V, poulie débrayable. Échange standard possible contre votre ancien alternateur."),
    part("Turbo 1.6 diesel", "moteur", 34900, 1, "Livré avec sa pochette de joints. Montage et réglage possibles à l'atelier.", "OCCASION"),
    part("Bougies d'allumage, lot de 4", "moteur", 3690, 9, "Culot de 16, écartement réglé à 0,8 mm."),
    part("Batterie 70 Ah 12 V", "batteries", 8900, 5, "Démarrage 640 A. Reprise de votre ancienne batterie."),
    part("Plaquettes de frein avant", "freinage", 3450, 7, "Jeu de 4 plaquettes pour l'essieu avant, avec témoin d'usure."),
    part("Phare avant gauche", "phares", 14900, 1, "Optique complète, réglage électrique. Pose et réglage du faisceau à l'atelier.", "OCCASION"),
    part("Disque de frein ventilé avant", "freinage", 4290, 6, "Diamètre 280 mm, épaisseur 22 mm. Vendu à l'unité, à remplacer par paire."),
  ];
  for (const [index, product] of products.entries()) {
    const reference = `DEMO-${String(index + 1).padStart(2, "0")}`;
    await db.product.upsert({
      where: { reference },
      update: {},
      create: { ...product, reference, slug: reference.toLowerCase(), published: true },
    });
  }
}

type Work = [site: "PROLUXE" | "CENTRALE", service: string, label: string, cents: number, durationMin: number];

const WORKS: Work[] = [
  ["PROLUXE", "Remplacement de pare-brise", "Pare-brise, pose comprise", 48900, 90],
  ["CENTRALE", "Montage de pneus", "Quatre pneus montés et équilibrés", 33960, 60],
  ["PROLUXE", "Réparation d'impact", "Réparation d'un impact", 9000, 30],
  ["CENTRALE", "Mécanique", "Disques et plaquettes avant, pose comprise", 23900, 120],
  ["PROLUXE", "Remplacement de pare-brise", "Pare-brise chauffant, pose comprise", 62900, 120],
  ["CENTRALE", "Carrosserie", "Reprise d'une aile, peinture comprise", 41000, 180],
  ["PROLUXE", "Vitre latérale", "Vitre latérale avant, pose comprise", 21900, 60],
  ["CENTRALE", "Mécanique", "Alternateur, pose comprise", 29900, 120],
  ["PROLUXE", "Lunette arrière", "Lunette arrière chauffante, pose comprise", 34900, 90],
  ["PROLUXE", "Calibrage des caméras", "Calibrage de la caméra avant", 17900, 60],
];

const PEOPLE = [
  ["Karim Benali", "Renault Clio 4", "FT-482-KL"], ["Sophie Laurent", "Peugeot 208", "GB-719-MN"],
  ["Marc Delattre", "Volkswagen Golf 7", "EH-305-QS"], ["Amina Diallo", "Citroën C3", "FZ-158-RT"],
  ["Julien Moreau", "Mercedes Classe A", "GK-640-VB"], ["Nadia Cherif", "Dacia Sandero", "FR-927-HD"],
  ["Thomas Girard", "Ford Fiesta", "EP-263-WX"], ["Claire Fontaine", "Toyota Yaris", "GD-814-CA"],
  ["Yanis Haddad", "BMW Série 1", "FL-391-JP"], ["Émilie Rousseau", "Renault Captur", "GH-576-ZN"],
  ["Paulo Ferreira", "Renault Trafic", "EW-042-GD"], ["Inès Marchand", "Fiat 500", "FC-688-LE"],
  ["Olivier Petit", "Peugeot 3008", "GA-135-TY"], ["Lucie Bernard", "Opel Corsa", "EZ-450-BR"],
] as const;

async function issuers() {
  const base = { legalForm: "SASU", headOffice: "ZI des Ardilles, chemin des Ardilles, 78680 Épône" };
  const rows = [
    { site: "PROLUXE" as const, legalName: "Proluxe Pare Brise", siren: "949970891", vatNumber: vatNumberOf("949970891"), ...base },
    { site: "CENTRALE" as const, legalName: "La Centrale des Pneus", siren: "108218264", vatNumber: vatNumberOf("108218264"), ...base },
  ];
  const found: Issuer[] = [];
  for (const row of rows) found.push(await db.issuer.upsert({ where: { site: row.site }, update: {}, create: row }));
  return Object.fromEntries(found.map((row) => [row.site, row]));
}

async function demoActivity() {
  if (await db.customer.count({ where: { note: DEMO_NOTE } })) return;
  const sellers = await issuers();
  const now = new Date();
  const today = toParisInput(now).slice(0, 10);
  const dayAt = (days: number) => {
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date;
  };
  const isOpen = (day: Date) => day.getUTCDay() !== 0;
  const at = (day: Date, time: string) => fromParisInput(`${day.toISOString().slice(0, 10)}T${time}`)!;
  /** Le n-ième jour ouvré à partir d'aujourd'hui, dans un sens ou dans l'autre. */
  const workday = (count: number) => {
    let offset = 0;
    for (let left = Math.abs(count); left > 0; ) {
      offset += Math.sign(count);
      if (isOpen(dayAt(offset))) left--;
    }
    return dayAt(offset);
  };

  const customers = [];
  for (const [index, [name, vehicle, plate]] of PEOPLE.entries()) {
    const customer = await db.customer.create({
      data: {
        name,
        // Plage de numéros réservée à la fiction.
        phone: `+3363998${String(1000 + index)}`.slice(0, 12),
        email: `${name.split(" ")[0].normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase()}@exemple.test`,
        address: `${index + 3} rue de l'Exemple, 78680 Épône`,
        note: DEMO_NOTE,
      },
    });
    customers.push({ ...customer, vehicle, plate });
  }
  const book = (person: number, work: number, status: "NOUVEAU" | "CONFIRME" | "TERMINE", scheduledAt: Date | null, more = {}) => {
    const { id: customerId, vehicle, plate } = customers[person % customers.length];
    const [site, service, , , durationMin] = WORKS[work % WORKS.length];
    return db.appointment.create({ data: { customerId, vehicle, plate, site, service, durationMin, status, scheduledAt, ...more } });
  };

  // Du 1er du mois dernier à hier : travaux finis, facturés le soir même.
  const [year, month] = today.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, month - 2, 1, 12));
  const counters: Record<string, number> = {};
  let turn = 0;
  for (let day = firstDay; day < dayAt(0); day = new Date(day.getTime() + 86_400_000)) {
    if (!isOpen(day)) continue;
    const jobs = [1, 2, 1, 3, 0, 2, 1][turn % 7];
    for (let job = 0; job < jobs; job++) {
      const work = WORKS[(turn * 3 + job * 7) % WORKS.length];
      const person = turn + job * 5;
      const start = at(day, ["10:00", "13:30", "16:00"][job]);
      const appointment = await book(person, WORKS.indexOf(work), "TERMINE", start);
      const customer = customers[person % customers.length];
      const seller = sellers[work[0]];
      const key = `${work[0]}-${day.getUTCFullYear()}`;
      counters[key] = (counters[key] ?? 0) + 1;
      const issuedAt = new Date(start.getTime() + work[4] * 60_000);
      const lines = [{ label: work[2], quantity: 1, unitCents: work[3] }];
      await db.invoice.create({
        data: {
          site: work[0],
          number: `${work[0][0]}-${day.getUTCFullYear()}-${String(counters[key]).padStart(4, "0")}`,
          issuedAt,
          serviceDate: day,
          seller,
          lines,
          ...invoiceTotals(lines, seller.vatExempt),
          buyerName: customer.name,
          buyerAddress: customer.address,
          buyerEmail: customer.email,
          vehicle: customer.vehicle,
          plate: customer.plate,
          customerId: customer.id,
          appointmentId: appointment.id,
          sentAt: issuedAt,
        },
      });
    }
    turn++;
  }
  for (const [key, last] of Object.entries(counters)) {
    const [site, invoiceYear] = key.split("-");
    await db.invoiceCounter.create({ data: { site: site as Work[0], year: Number(invoiceYear), last } });
  }
  // La dernière facture n'est pas encore partie.
  const latest = await db.invoice.findFirstOrThrow({ orderBy: { issuedAt: "desc" } });
  await db.invoice.update({ where: { id: latest.id }, data: { sentAt: null } });

  // Un travail fini à facturer, une journée en cours, une semaine qui se remplit, trois demandes à rappeler.
  await book(4, 8, "TERMINE", at(workday(-1), "17:00"));
  await book(0, 0, "CONFIRME", at(dayAt(0), "10:00"));
  await book(1, 3, "CONFIRME", at(dayAt(0), "13:30"));
  await book(8, 9, "CONFIRME", at(dayAt(0), "16:00"));
  for (const [index, [offset, time, work]] of ([
    [1, "10:00", 4], [1, "14:00", 1], [2, "10:30", 6], [2, "11:00", 5], [3, "15:00", 2], [4, "10:00", 0], [4, "14:30", 7],
  ] as const).entries()) {
    await book(index + 5, work, "CONFIRME", at(workday(offset), time));
  }
  const wish = new Date(`${workday(2).toISOString().slice(0, 10)}T00:00:00Z`);
  await book(12, 0, "NOUVEAU", null, { preferredDate: wish, message: "Fissure de vingt centimètres côté conducteur.", insurer: "Assureur fictif" });
  await book(13, 1, "NOUVEAU", null, { message: "Mes deux pneus avant sont usés à l'intérieur." });
  await book(11, 2, "NOUVEAU", null, { preferredDate: wish });

  const order = async (person: number, references: [string, number][], more: object) => {
    const products = await db.product.findMany({ where: { reference: { in: references.map(([reference]) => reference) } } });
    const items = references.map(([reference, quantity]) => {
      const product = products.find((candidate) => candidate.reference === reference)!;
      return { productId: product.id, name: productLabel(product), unitCents: product.priceCents, quantity };
    });
    await db.order.create({
      data: {
        customerId: customers[person].id,
        totalCents: items.reduce((sum, item) => sum + item.unitCents * item.quantity, 0),
        items: { create: items },
        ...more,
      },
    });
  };
  await order(6, [["DEMO-02", 2]], { status: "RETIREE", createdAt: at(workday(-6), "11:20"), pickedUpAt: at(workday(-4), "17:10") });
  await order(9, [["DEMO-11", 1]], { status: "PRETE", createdAt: at(workday(-2), "18:05") });
  await order(3, [["DEMO-14", 2], ["DEMO-12", 1]], { createdAt: at(workday(-1), "12:40"), message: "Je passe samedi matin si c'est prêt." });
}

const ids = await categories();
if (process.env.SEED_DEMO === "1") {
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("Les données de démonstration ne vont que sur une base locale.");
  }
  await demoProducts(ids);
  await demoActivity();
}
await db.$disconnect();
console.log("Base prête.");
