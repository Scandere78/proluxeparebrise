import "server-only";
import { randomUUID } from "node:crypto";
import type { CarMove } from "@/app/actions/admin-workshop";
import { spell } from "@/lib/admin/calendar";
import { SITE_LABEL } from "@/lib/admin/labels";
import type { Hit, Job, Part, Proposal } from "@/lib/admin/assistant-parts";
import { customerSearch, INVOICE_TO_COLLECT, plateSearch } from "@/lib/admin/list";
import { adminLinks } from "@/lib/admin/nav";
import { monthlyRevenue } from "@/lib/admin/revenue";
import { stageLabel, stageOf } from "@/lib/admin/stages";
import { hasDay, hasTime, hasWork, isCountSaid, isDaySaid, isPhoneSaid, isSaid, isTimeSaid, onlyAmount, saidWork, searchWords, type Step } from "@/lib/assistant";
import { spotCode } from "@/lib/barcode";
import { plain, sameBuyer, words } from "@/lib/buyer-name";
import { db } from "@/lib/db";
import { formatDateTime, formatDay, formatEuros, productLabel } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { Site } from "@/lib/generated/prisma/enums";
import { isSaidEmail, PAYMENT_WORDS, saidNumbers, saidPayment } from "@/lib/invoice-draft";
import { PAYMENT_METHODS } from "@/lib/invoice-schemas";
import { literal } from "@/lib/like";
import { isMailReady } from "@/lib/mail";
import { spokenDate } from "@/lib/notify";
import { fromParisInput, parisBounds, toParisInput } from "@/lib/paris-time";
import { SERVICE_MINUTES, SITE_KEYS } from "@/lib/sites";
import { formatPhone, normalizePhone } from "@/lib/validation";

type Context = {
  /** La dernière phrase seule : un prix ou un paiement ne se reprend jamais d'une demande d'avant. */
  last: string;
  /** Avec les demandes en attente qu'elle complète : ce que le modèle rend doit s'y trouver. */
  said: string;
  /** Toute la conversation : « préviens-le » désigne quelqu'un nommé plus haut. */
  known: string;
  garage: Site | undefined;
  /** La fiche affichée : « elle est finie » parle d'elle. */
  page: string;
  now: Date;
  /** Une étape d'avant, dans la même demande, termine le travail : la suite peut en dépendre. */
  willBeDone: boolean;
  /** La seule facture demandée : son prix ne peut pas être celui d'une autre. */
  isOnlyInvoice: boolean;
  /** Un seul paiement : tout montant dit doit être le reste à payer. */
  isOnlyPayment: boolean;
};

const MANY = 6;
const DAY_MANY = 20;
const contains = (word: string) => ({ contains: literal(word), mode: "insensitive" as const });
const say = (text: string, hits?: Hit[]): Part => ({ kind: "say", text, hits });
const ask = (text: string, hits?: Hit[]): Part => ({ kind: "ask", text, hits });
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count > 1 ? many : one}`;

const carData = {
  customer: { select: { name: true, company: true, phone: true, email: true } },
  invoices: { where: { kind: "FACTURE", creditedById: null }, select: { sentAt: true, handedAt: true } },
} satisfies Prisma.AppointmentInclude;
type Car = Prisma.AppointmentGetPayload<{ include: typeof carData }>;

const carName = (car: Car) => [car.vehicle || "Voiture", car.plate, `de ${car.customer.name}`].filter(Boolean).join(" ");
const carText = (car: Car) => [car.vehicle, car.plate, car.contactName, car.customer.name, car.customer.company, car.customer.phone.replace("+33", "0")].join(" ");
const carDate = (car: Car) => (car.scheduledAt ? `${car.service}, ${spokenDate(car.scheduledAt)}` : car.service);
const carEmail = (car: Car) => car.contactEmail || car.customer.email;
const carHit = (car: Car): Hit => {
  const stage = stageOf(car);
  return {
    title: [car.vehicle || car.service, car.plate, car.customer.name].filter(Boolean).join(", "),
    detail: [stage ? stageLabel(stage) : car.status === "ANNULE" ? "Annulé" : "Rendue", car.scheduledAt && formatDateTime(car.scheduledAt)].filter(Boolean).join(", "),
    href: `/admin/rendez-vous/${car.id}`,
  };
};

/** Chaque mot doit se retrouver dans la fiche : « clio martin » ne rend pas toutes les Clio. */
const carWhere = (all: string[]): Prisma.AppointmentWhereInput => ({
  AND: all.map((word) => ({ OR: [...plateSearch(word), { vehicle: contains(word) }, { contactName: contains(word) }, { customer: customerSearch(word) }] })),
});
const invoiceWhere = (all: string[]): Prisma.InvoiceWhereInput => ({
  AND: all.map((word) => ({ OR: [...plateSearch(word), { number: contains(word) }, { buyerName: contains(word) }, { vehicle: contains(word) }] })),
});
const productWhere = (all: string[]): Prisma.ProductWhereInput => ({
  AND: all.map((word) => {
    const size = /^r?(\d{2,3})$/.exec(word)?.[1];
    return { OR: [{ name: contains(word.replace(/s$/, "")) }, { brand: contains(word) }, { reference: contains(word) }, ...(size ? [{ width: Number(size) }, { height: Number(size) }, { diameter: Number(size) }] : [])] };
  }),
});

const cars = (where: Prisma.AppointmentWhereInput, { garage }: Context) =>
  db.appointment.findMany({ where: { AND: [where, { site: garage }] }, include: carData, orderBy: { scheduledAt: "desc" }, take: MANY });
const invoices = (where: Prisma.InvoiceWhereInput, { garage }: Context) =>
  db.invoice.findMany({ where: { AND: [where, { site: garage }] }, omit: { pdf: true }, orderBy: { issuedAt: "desc" }, take: MANY });
const products = (where: Prisma.ProductWhereInput, { garage }: Context) =>
  db.product.findMany({ where: { AND: [where, { category: { site: garage === "PROLUXE" ? undefined : garage } }] }, omit: { description: true }, include: { spot: true }, orderBy: { updatedAt: "desc" }, take: MANY });
type Invoice = Awaited<ReturnType<typeof invoices>>[number];
type Product = Awaited<ReturnType<typeof products>>[number];

const due = (invoice: { totalCents: number; depositCents: number }) => invoice.totalCents - invoice.depositCents;
const invoiceHit = (invoice: Invoice): Hit => ({
  title: `${invoice.number}, ${invoice.buyerName}`,
  detail: `${formatEuros(due(invoice))}, ${formatDay(new Date(toParisInput(invoice.issuedAt).slice(0, 10)))}`,
  href: `/admin/factures/${invoice.id}`,
});
const productHit = (product: Product): Hit => ({
  title: productLabel(product),
  detail: [`${product.stock} en stock`, formatEuros(product.priceCents), product.spot && `étagère ${spotCode(product.spot)}`].filter(Boolean).join(", "),
  href: `/admin/produits/${product.id}`,
});

const shownId = (page: string, section: string) => new RegExp(`^/admin/${section}/([a-z0-9]{20,40})$`).exec(page)?.[1];

/** Ce que la phrase désigne. Un mot ajouté par le modèle est retiré : il ferait trouver un autre client. */
function target(step: Step, { known, page }: Context, section: string) {
  // « ab123cd » se dit d'un bloc : la plaque se vérifie entière avant de l'être mot à mot.
  const isWhole = isSaid(step.who, known);
  const named = searchWords(step.who);
  const all = named.filter((word) => isWhole || isSaid(word, known));
  const id = named.length ? undefined : shownId(page, section);
  return { all, id, isLost: named.length > 0 && !all.length, isSure: Boolean(id) || (all.length > 0 && all.length === named.length) };
}

/** « martin » trouve aussi Martinez. Le mot entier passe devant ; sinon le garage confirme lequel. */
function narrow<T>(found: T[], all: string[], text: (item: T) => string) {
  const exact = found.filter((item) => {
    const own: string[] = words(text(item));
    // Une plaque dite d'un bloc est coupée par ses tirets dans la fiche : avec un chiffre, un morceau suffit.
    return all.every((word) => own.includes(plain(word)) || (/\d/.test(word) && own.join("").includes(plain(word))));
  });
  return exact.length ? { found: exact, isExact: true } : { found, isExact: false };
}

/** Un seul résultat : le geste est prêt. Plusieurs : le garage choisit. Aucun : on montre ce qui ressemble. */
function propose<T>(found: T[], what: string, label: (item: T) => Hit, build: (item: T) => Proposal | string, isSure = true): Part {
  if (found.length === 1 && isSure) {
    const proposal = build(found[0]);
    return typeof proposal === "string" ? say(proposal, [label(found[0])]) : { kind: "act", proposal };
  }
  const choices = found.flatMap((item) => {
    const proposal = build(item);
    return typeof proposal === "string" ? [] : [{ label: label(item).title, detail: label(item).detail, proposal }];
  });
  const text = found.length < MANY ? what : `${what} Si ce n'est pas dans la liste, précisez.`;
  return choices.length ? { kind: "choose", text, choices } : say("Aucun de ces choix ne permet ce geste.", found.map(label));
}

async function onCar(step: Step, context: Context, allowed: Prisma.AppointmentWhereInput, none: string, build: (car: Car) => Proposal | string, isToday = false): Promise<Part> {
  const { all, id, isLost, isSure } = target(step, context, "rendez-vous");
  if (isLost) return ask("Quelle voiture ? Dites la plaque ou le nom du client.");
  const wanted = id ? { id } : carWhere(all);
  const { found, isExact } = narrow(await cars({ AND: [wanted, allowed] }, context), all, carText);
  // « La Clio est finie » ne parle sans doute pas de celle qui vient la semaine prochaine.
  const isLater = isToday && found.some((car) => car.scheduledAt && car.scheduledAt >= parisBounds(context.now).dayEnd);
  if (found.length) return propose(found, "Quelle voiture ?", carHit, build, isSure && (Boolean(id) || isExact) && !isLater);
  const others = all.length || id ? await cars(wanted, context) : [];
  return others.length ? say(none, others.map(carHit)) : ask(step.who ? `Je ne trouve pas « ${step.who} ».` : "Quelle voiture ? Dites la plaque ou le nom du client.");
}

const MOVES = {
  START: { move: "start", back: "unstart", title: "Commencer", button: "Commencer", allowed: { status: "CONFIRME", startedAt: null }, none: "Cette voiture n'attend pas de travail." },
  FINISH: { move: "finish", back: "unfinish", title: "Travail terminé sur", button: "C'est fini", allowed: { status: "CONFIRME" }, none: "Cette voiture n'est pas en cours." },
  GIVE_BACK: { move: "giveBack", back: "ungiveBack", title: "Clés rendues,", button: "Voiture rendue", allowed: { status: "TERMINE", pickedUpAt: null }, none: "Le travail doit être terminé avant de rendre les clés." },
} satisfies Record<string, { move: CarMove; back: CarMove; title: string; button: string; allowed: Prisma.AppointmentWhereInput; none: string }>;

/** Le mail ne part que s'il y a une adresse et une boîte reliée : on le dit avant, pas après. */
const mailFact = (site: Site, email: string) =>
  !email ? "Pas d'e-mail : le client n'est pas prévenu" : isMailReady(site) ? `Un mail part à ${email}` : "Boîte mail pas reliée : le client n'est pas prévenu";

const write = (car: Car, news: "date" | "ready" | "review", title: string): Proposal | string => {
  if (!carEmail(car)) return `Ce client n'a pas laissé d'e-mail. Son téléphone : ${formatPhone(car.customer.phone)}.`;
  if (!isMailReady(car.site)) return `La boîte mail de ${SITE_LABEL[car.site]} n'est pas reliée. Téléphone du client : ${formatPhone(car.customer.phone)}.`;
  const sentAt = news === "ready" ? car.readyToldAt : news === "review" ? car.reviewAskedAt : null;
  const fact = news === "date" && car.scheduledAt ? spokenDate(car.scheduledAt) : carName(car);
  return { title: `${title} ${car.customer.name}`, facts: [fact, ...(sentAt ? [`Déjà envoyé, ${spokenDate(sentAt)}`] : []), mailFact(car.site, carEmail(car))], button: "Envoyer", job: { do: "write", id: car.id, news } };
};

/** Le jour et l'heure dits. Ce qui n'est pas dit reste vide. */
function when(step: Step, { last, said, now }: Context) {
  const today = toParisInput(now).slice(0, 10);
  return { today, day: isDaySaid(step.date, last, today) || (!hasDay(last) && isDaySaid(step.date, said, today)) ? step.date : "", time: isTimeSaid(step.time, hasTime(last) ? last : said) ? step.time : "" };
}

async function addCar(step: Step, context: Context): Promise<Part> {
  const { last, said, garage, now } = context;
  const { today, day, time } = when(step, context);
  // « est là » avec son accent : « c'est la Golf » n'en est pas un.
  const HERE = /(est là|vient d.arriver|maintenant|tout de suite)(?!\p{L})/u;
  const isHereIn = (text: string) => HERE.test(text.toLowerCase()) && !hasTime(text) && !hasDay(text);
  const isHere = (!step.date || step.date === today) && (isHereIn(last) || isHereIn(said));
  const spokenName = isSaid(step.name, said) ? step.name.trim() : "";
  const spokenPhone = isPhoneSaid(step.phone, said) ? (normalizePhone(step.phone) ?? "") : "";
  const nameWords = searchWords(spokenName);
  const known = spokenPhone
    ? await db.customer.findMany({ where: { phone: spokenPhone }, take: 1 })
    : nameWords.length
      ? (await db.customer.findMany({ where: { AND: nameWords.map((word) => customerSearch(word)!) }, take: MANY })).filter(({ name }) => sameBuyer(name, spokenName))
      : [];
  const customer = known.length === 1 ? known[0] : null;
  const name = spokenName || customer?.name || "";
  const phone = spokenPhone || customer?.phone || "";
  const isServiceSaid = saidWork(said).length > 0 || searchWords(step.service).some((word) => word.length > 3 && isSaid(word, said));
  const service = step.service.trim();
  const missing = [
    ...(service.length < 2 ? ["le travail à faire"] : []),
    ...(isHere ? [] : [...(day ? [] : ["le jour"]), ...(time ? [] : ["l'heure"])]),
    ...(name.length < 2 ? ["le nom du client"] : []),
    ...(phone ? [] : ["son téléphone"]),
  ];
  if (missing.length) {
    const lead = known.length > 1 ? "Plusieurs clients portent ce nom. " : "";
    return ask(`${lead}Il me manque ${missing.join(", ").replace(/, ([^,]*)$/, " et $1")}.`);
  }
  const at = isHere ? toParisInput(now) : `${day}T${time}`;
  const start = fromParisInput(at)!;
  if (!isHere && start < now) return ask(`${spokenDate(start)}, c'est déjà passé. Quel jour et quelle heure ?`);

  const email = isSaidEmail(plain(step.email), plain(said)) ? plain(step.email) : (customer?.email ?? "");
  const vehicle = isSaid(step.vehicle, said) ? step.vehicle.trim() : "";
  const plate = isSaid(step.plate, said) ? step.plate.trim() : "";
  const owner = customer && !sameBuyer(customer.name, name) ? `Ce numéro est celui de ${customer.name} : le rendez-vous ira sur sa fiche` : customer && `Client déjà connu : ${customer.name}`;
  const build = (site: Site): Proposal => {
    const durationMin = SERVICE_MINUTES[site][service] ?? 60;
    return {
      title: `${service}, ${SITE_LABEL[site]}`,
      facts: [
        isHere ? `Commence maintenant, ${spell(durationMin)}` : `${spokenDate(start)}, ${spell(durationMin)}`,
        [name, formatPhone(phone)].join(", "),
        ...(owner ? [owner] : []),
        ...(isServiceSaid ? [] : [`Travail compris ainsi : ${service}, à vérifier`]),
        [vehicle, plate.toUpperCase()].filter(Boolean).join(", ") || "Voiture non précisée",
        ...(isHere ? [] : [mailFact(site, email)]),
      ],
      button: isHere ? "Commencer" : "Mettre au planning",
      job: { do: "add", fields: { site, service, name, phone, email, vehicle, plate, scheduledAt: at, durationMin: String(durationMin), adminNote: "", start: isHere ? "oui" : "" } },
    };
  };
  // « les pneus de Mme Roy » dit au tableau de Proluxe : le garage nommé passe devant celui qui est ouvert.
  const site = step.garage || garage;
  if (site) return { kind: "act", proposal: build(site) };
  return { kind: "choose", text: "Pour quel site ?", choices: SITE_KEYS.map((one) => ({ label: SITE_LABEL[one], detail: "", proposal: build(one) })) };
}

function moveTo(step: Step, context: Context) {
  const { day, time } = when(step, context);
  return (car: Car): Proposal | string => {
    const before = car.scheduledAt && toParisInput(car.scheduledAt);
    const [date, hour] = [day || before?.slice(0, 10), time || before?.slice(11)];
    if (!date || !hour) return `Il me manque ${date ? "l'heure" : "le jour"}. Redites la voiture, le jour et l'heure.`;
    const at = `${date}T${hour}`;
    const start = fromParisInput(at)!;
    if (start < context.now) return `${spokenDate(start)}, c'est déjà passé.`;
    if (at === before && car.status === "CONFIRME") return "Elle est déjà à cette heure-là.";
    const status = car.status === "NOUVEAU" ? "NOUVEAU" : "CONFIRME";
    const news = write(car, "date", "Prévenir");
    return {
      title: `Déplacer ${carName(car)}`,
      facts: [...(car.scheduledAt ? [`Avant : ${spokenDate(car.scheduledAt)}`] : []), `Nouvel horaire : ${spokenDate(start)}`, ...(status === "NOUVEAU" ? ["Sa demande est acceptée"] : []), "Le client n'est pas encore prévenu"],
      button: "Déplacer",
      job: { do: "move", id: car.id, seen: { status, at: before ?? null, durationMin: car.durationMin }, next: { status: "CONFIRME", at, durationMin: car.durationMin } },
      ...(typeof news !== "string" && { next: { button: "Prévenir le client par mail", job: news.job } }),
    };
  };
}

/** Un travail, un prix : la facture se prépare ici. Tout le reste passe par le formulaire, que l'IA remplit. */
async function invoice(step: Step, context: Context): Promise<Part> {
  const { last, garage, now, isOnlyInvoice } = context;
  const { all, id, isSure } = target(step, context, "rendez-vous");
  const open = { status: { in: ["CONFIRME", "TERMINE"] }, invoices: { none: { kind: "FACTURE", creditedById: null } } } satisfies Prisma.AppointmentWhereInput;
  const wanted = id ? { id } : carWhere(all);
  const { found, isExact } = narrow(all.length || id ? await cars({ AND: [wanted, open] }, context) : [], all, carText);
  const cents = isOnlyInvoice ? onlyAmount(last, step.who) : null;
  const work = [...saidWork(last), ...saidWork(step.service)];
  const isOtherWork = (service: string) => !hasWork(service, work) || (step.service.trim() !== "" && !searchWords(step.service).some((word) => word.length > 3 && isSaid(word, service)));
  const hasPayment = /\b(pay|regl|encaiss|carte|cb|cheque|espece|liquide|virement)/.test(plain(last));
  const paymentMethod = saidPayment(step.method, last, saidNumbers(plain(last)));
  const site = step.garage || garage;
  const form = {
    href: `/admin/factures/nouvelle${site ? `?garage=${site}` : ""}`,
    ...(isOnlyInvoice && { sentence: last }),
    ...(site && { site }),
  };
  const isLater = found.some((car) => car.scheduledAt && car.scheduledAt >= parisBounds(now).dayEnd);
  if (found.length > 1 || (found.length === 1 && (!isSure || (!id && !isExact) || isLater))) {
    return ask("Quelle voiture facturer ?", [...found.map(carHit), { title: "Aucune de ces voitures", detail: "Facture libre", ...form }]);
  }
  if (found.length === 1) {
    const [car] = found;
    const issuer = await db.issuer.count({ where: { site: car.site } });
    if (!cents || !issuer || isOtherWork(car.service) || (hasPayment && !paymentMethod)) {
      return { kind: "open", text: `Je vous ouvre ${carName(car)} : sa facture s'y termine.`, href: `/admin/rendez-vous/${car.id}` };
    }
    const buyerEmail = carEmail(car);
    const isSending = Boolean(buyerEmail) && isMailReady(car.site);
    return {
      kind: "act",
      proposal: {
        title: `Facturer ${carName(car)}`,
        facts: [
          `${car.service}, ${formatEuros(cents)} TTC`,
          ...(car.scheduledAt ? [`Rendez-vous : ${spokenDate(car.scheduledAt)}`] : []),
          ...(car.status === "CONFIRME" ? ["Le travail est noté terminé"] : []),
          `Au nom de ${car.customer.company || car.customer.name}`,
          isSending ? `La facture part à ${buyerEmail}` : "La facture se crée sans partir",
          ...(paymentMethod ? [paymentMethod === "Virement" ? "À régler par virement" : `Notée payée, ${paymentMethod.toLowerCase()}`] : []),
        ],
        button: isSending ? "Créer et envoyer" : "Créer la facture",
        job: {
          do: "bill",
          fields: { id: randomUUID(), appointmentId: car.id, label: car.service, quantity: "1", price: (cents / 100).toFixed(2).replace(".", ","), buyerEmail, paymentMethod },
        },
      },
    };
  }
  const billed = isSure ? await cars({ AND: [wanted, { invoices: { some: { kind: "FACTURE", creditedById: null } } }] }, context) : [];
  if (billed.length) return say("Déjà facturé. Pour autre chose, faites une facture libre.", [...billed.map(carHit), { title: "Facture libre", detail: "Sans rendez-vous", ...form }]);
  return { kind: "open", text: isOnlyInvoice ? "Je vous ouvre la facture et je la remplis." : "Faites cette facture à part.", ...form };
}

async function onInvoice(step: Step, context: Context, allowed: Prisma.InvoiceWhereInput, none: string, build: (invoice: Invoice) => Proposal | string) {
  const { all, id, isLost, isSure } = target(step, context, "factures");
  if (isLost) return ask("Quelle facture ? Dites son numéro ou le nom du client.");
  const wanted = id ? { id } : invoiceWhere(all);
  const { found, isExact } = narrow(await invoices({ AND: [wanted, { kind: "FACTURE", creditedById: null }, allowed] }, context), all, (one) => [one.number, one.buyerName, one.vehicle, one.plate].join(" "));
  if (found.length) return propose(found, "Quelle facture ?", invoiceHit, build, isSure && (Boolean(id) || isExact));
  const others = all.length || id ? await invoices(wanted, context) : [];
  return others.length ? say(none, others.map(invoiceHit)) : ask(step.who ? `Je ne trouve pas de facture pour « ${step.who} ».` : "Quelle facture ? Dites son numéro ou le nom du client.");
}

/** Pas encore, ou pas tout. « L'assurance a payé » compte bien comme payé. */
const UNPAID = /\b(pas|non|jamais|reste|moitie|doit|devra|paiera|payera|reglera|va|demain|bientot|quand|a (payer|regler)|fois|franchise)\b/;

async function paid(step: Step, context: Context): Promise<Part> {
  const said = plain(/\b(pay|regl|encaiss)/.test(plain(context.last)) ? context.last : context.said);
  if (UNPAID.test(said)) return ask("Payée en entier ? Dites : la facture de ce client est payée, par carte.");
  const method = PAYMENT_METHODS.find((name) => name === step.method && PAYMENT_WORDS[name].test(said));
  const amounts = [...said.matchAll(/\d[\d ]*(?:[.,]\d{1,2})? ?(?:€|euros?\b)(?: ?\d{2}(?!\d))?/g)].flatMap(([amount]) => saidNumbers(amount));
  const build = (how: (typeof PAYMENT_METHODS)[number]) => (found: Invoice): Proposal | string => amounts.length > 0 && !amounts[context.isOnlyPayment ? "every" : "some"](({ value }) => value === due(found)) ? `Il reste ${formatEuros(due(found))} à payer sur cette facture, pas le montant dit. Voyez la facture.` : ({
    title: `Facture ${found.number} payée`,
    facts: [found.buyerName, `${formatEuros(due(found))}, ${how.toLowerCase()}`],
    button: "Noter payée",
    job: { do: "paid", id: found.id, method: how },
  });
  const part = await onInvoice(step, context, { paidAt: null }, "Cette facture est déjà payée.", build(method ?? "Carte bancaire"));
  if (method || part.kind === "say" || part.kind === "ask") return part;
  if (part.kind === "choose") return ask("Quelle facture, et payée comment ? Carte, espèces, chèque ou virement.", part.choices.map(({ label, detail, proposal }) => ({ title: label, detail, href: `/admin/factures/${"id" in proposal.job ? proposal.job.id : ""}` })));
  if (part.kind !== "act" || part.proposal.job.do !== "paid") return part;
  const { proposal } = part;
  const { id } = part.proposal.job;
  return {
    kind: "choose",
    text: `${proposal.title} : comment ?`,
    choices: PAYMENT_METHODS.map((how) => ({
      label: how,
      detail: "",
      proposal: { ...proposal, facts: [proposal.facts[0], `${proposal.facts[1].replace(/, [^,]*$/, "")}, ${how.toLowerCase()}`], job: { do: "paid", id, method: how } satisfies Job },
    })),
  };
}

async function orderReady(step: Step, context: Context): Promise<Part> {
  const { all, isLost, isSure } = target(step, context, "commandes");
  if (isLost) return ask("Quelle commande ? Dites son numéro ou le nom du client.");
  const data = { customer: { select: { name: true, email: true } }, items: { select: { name: true, quantity: true } } };
  const found = await db.order.findMany({
    where: { AND: [{ status: "NOUVELLE" }, ...all.map((word) => ({ OR: [...(/^\d{1,7}$/.test(word) ? [{ number: Number(word) }] : []), { customer: customerSearch(word) }] }))] },
    include: data,
    orderBy: { createdAt: "asc" },
    take: MANY,
  });
  if (!found.length) return say(all.length ? `Pas de commande à préparer pour « ${step.who} ».` : "Aucune commande à préparer.");
  return propose(
    found,
    "Quelle commande ?",
    (order) => ({ title: `Commande ${order.number}, ${order.customer.name}`, detail: formatEuros(order.totalCents), href: `/admin/commandes?numero=${order.number}` }),
    (order) => ({
      title: `Commande ${order.number} prête`,
      facts: [order.customer.name, order.items.map((item) => `${item.quantity} × ${item.name}`).join(", "), mailFact("CENTRALE", order.contactEmail || order.customer.email)],
      button: "C'est prêt",
      job: { do: "orderReady", id: order.id },
    }),
    isSure,
  );
}

async function onProduct(step: Step, context: Context, build: (product: Product) => Proposal | string): Promise<Part> {
  const { all, id, isSure } = target(step, context, "produits");
  if (!all.length && !id) return ask("Quel produit ? Dites sa marque, sa taille ou sa référence.");
  const found = await products(id ? { id } : productWhere(all), context);
  return found.length ? propose(found, "Quel produit ?", productHit, build, isSure) : ask(`Je ne trouve pas « ${step.who} ».`);
}

function stock(step: Step, context: Context): Promise<Part> | Part {
  const { number } = step;
  if (number === null || !Number.isInteger(number) || number < 0 || !isCountSaid(number, context.said)) return ask("Combien de pièces ?");
  return onProduct(step, context, (product) => {
    const next = step.task === "STOCK_SET" ? number : product.stock + (step.task === "STOCK_ADD" ? number : -number);
    if (next < 0) return `Il n'en reste que ${product.stock}.`;
    if (next === product.stock) return `Le stock est déjà à ${next}.`;
    return { title: productLabel(product), facts: [`Stock : ${product.stock} devient ${next}`], button: "Changer le stock", job: { do: "stock", id: product.id, seen: product.stock, stock: next } };
  });
}

function price(step: Step, context: Context): Promise<Part> | Part {
  const cents = step.number === null ? 0 : Math.round(step.number * 100);
  if (cents <= 0 || !saidNumbers(plain(context.said)).some(({ value }) => value === cents)) return ask("Quel prix ?");
  return onProduct(step, context, (product) =>
    cents === product.priceCents
      ? `Le prix est déjà ${formatEuros(cents)}.`
      : {
          title: productLabel(product),
          facts: [`Prix : ${formatEuros(product.priceCents)} devient ${formatEuros(cents)}`, product.published ? "Visible tout de suite dans la boutique" : "Pas encore en vente"],
          button: "Changer le prix",
          job: { do: "price", id: product.id, seen: product.priceCents, cents },
        },
  );
}

async function find(step: Step, context: Context): Promise<Part> {
  const { all, id } = target(step, context, "rendez-vous");
  if (!all.length && !id) return ask("Que cherchez-vous ? Une plaque, un nom, une facture ou une pièce.");
  const isShop = context.garage !== "PROLUXE";
  const [carsFound, customers, invoicesFound, productsFound] = await Promise.all([
    cars(id ? { id } : carWhere(all), context),
    id ? [] : db.customer.findMany({ where: { AND: all.map((word) => customerSearch(word)!) }, take: 3 }),
    id ? [] : invoices(invoiceWhere(all), context),
    id || !isShop ? [] : products(productWhere(all), context),
  ]);
  const hits = [
    ...productsFound.map(productHit),
    ...carsFound.map(carHit),
    ...invoicesFound.map(invoiceHit),
    ...customers.map((customer): Hit => ({ title: customer.name, detail: formatPhone(customer.phone), href: `/admin/clients/${customer.id}` })),
  ].slice(0, 8);
  return hits.length ? say(hits.length === 1 ? "Voilà." : `${hits.length} résultats.`, hits) : say(`Rien trouvé pour « ${step.who || "cette fiche"} ».`);
}

async function day(step: Step, context: Context): Promise<Part> {
  const { today, day: asked } = when(step, context);
  // Une date rendue par le modèle mais introuvable dans la phrase : mieux vaut redemander qu'afficher le mauvais jour.
  if (step.date && step.date !== today && !asked) return ask("Quel jour ?");
  const { dayStart, dayEnd } = parisBounds(fromParisInput(`${asked || today}T12:00`)!);
  const found = await db.appointment.findMany({
    where: { site: context.garage, status: { in: ["CONFIRME", "TERMINE"] }, scheduledAt: { gte: dayStart, lt: dayEnd } },
    include: carData,
    orderBy: { scheduledAt: "asc" },
    take: DAY_MANY,
  });
  const name = spokenDate(dayStart).replace(/ à .*$/, "");
  return say(found.length ? `${plural(found.length, "voiture")} le ${name}${found.length === DAY_MANY ? ", et peut-être d'autres au calendrier" : ""}.` : `Aucune voiture le ${name}.`, found.map(carHit));
}

const HELP = "Je ne sais pas faire ça. Je prépare des rendez-vous, des factures, des mails au client, le stock et les prix, et je retrouve une voiture, un client ou une pièce.";

async function answer(step: Step, context: Context): Promise<Part> {
  const { garage, now, willBeDone } = context;
  const finished = { status: { in: willBeDone ? ["CONFIRME", "TERMINE"] : ["TERMINE"] }, pickedUpAt: null } satisfies Prisma.AppointmentWhereInput;
  switch (step.task) {
    case "DAY":
      return day(step, context);
    case "TO_CALL": {
      const [found, count] = await Promise.all([cars({ status: "NOUVEAU" }, context), db.appointment.count({ where: { status: "NOUVEAU", site: garage } })]);
      return say(count ? `${plural(count, "client")} à rappeler.${count > found.length ? ` En voici ${found.length}.` : ""}` : "Personne n'attend de réponse.", found.map(carHit));
    }
    case "TO_COLLECT": {
      const where = { ...INVOICE_TO_COLLECT, site: garage };
      const [found, { _sum, _count }] = await Promise.all([invoices(INVOICE_TO_COLLECT, context), db.invoice.aggregate({ where, _sum: { totalCents: true, depositCents: true }, _count: true })]);
      if (!_count) return say("Tout est payé.");
      return say(`${formatEuros((_sum.totalCents ?? 0) - (_sum.depositCents ?? 0))} à encaisser sur ${plural(_count, "facture")}.${_count > found.length ? ` Les ${found.length} dernières :` : ""}`, found.map(invoiceHit));
    }
    case "REVENUE": {
      const { current, previous } = await monthlyRevenue(garage, now);
      return say(`${formatEuros(current.at(-1) ?? 0)} facturés depuis le début du mois. Le mois dernier au même jour : ${formatEuros(previous[Math.min(current.length, previous.length) - 1] ?? 0)}.`);
    }
    case "ORDERS": {
      const count = await db.order.count({ where: { status: "NOUVELLE" } });
      const found = await db.order.findMany({ where: { status: "NOUVELLE" }, include: { customer: { select: { name: true } } }, orderBy: { createdAt: "asc" }, take: MANY });
      return say(count ? `${plural(count, "commande")} à préparer.${count > found.length ? ` Les ${found.length} plus anciennes :` : ""}` : "Aucune commande à préparer.", found.map((order) => ({ title: `Commande ${order.number}, ${order.customer.name}`, detail: formatEuros(order.totalCents), href: `/admin/commandes?numero=${order.number}` })));
    }
    case "FIND":
      return find(step, context);
    case "OPEN": {
      const wanted = words(step.who).map((word) => word.replace(/s$/, ""));
      const link = adminLinks(garage ?? "PROLUXE").find(({ label }) => wanted.includes(plain(label).replace(/s$/, "")));
      return link ? { kind: "open", text: `J'ouvre ${link.label}.`, href: link.href } : find(step, context);
    }
    case "ADD_CAR":
      return addCar(step, context);
    case "MOVE_CAR":
      // Dit mais pas compris : redemander, plutôt que garder l'ancien horaire sans rien dire.
      if (!when(step, context).day && (step.date || hasDay(context.last))) return ask("Quel jour ? Dites « mardi 12 », ou la date.");
      if (!when(step, context).time && (step.time || hasTime(context.last))) return ask("À quelle heure ?");
      return onCar(step, context, { status: { in: ["NOUVEAU", "CONFIRME"] } }, "Cette voiture n'est plus à déplacer.", moveTo(step, context));
    case "CONFIRM":
      return onCar(step, context, { status: "NOUVEAU", scheduledAt: { gt: now } }, "Il n'y a pas de créneau à confirmer ici.", (car) => ({
        title: `Confirmer ${carName(car)}`,
        facts: [`${spokenDate(car.scheduledAt!)}, ${car.service}`, mailFact(car.site, carEmail(car))],
        button: "Confirmer",
        job: { do: "confirm", id: car.id },
      }));
    case "START":
    case "FINISH":
    case "GIVE_BACK": {
      const { move, back, title, button, allowed, none } = MOVES[step.task];
      return onCar(step, context, step.task === "GIVE_BACK" ? finished : allowed, none, (car) => {
        const news = step.task === "FINISH" && !car.readyToldAt ? write(car, "ready", "Prévenir") : "";
        return {
          title: `${title} ${carName(car)}`,
          facts: [carDate(car)],
          button,
          job: { do: "car", id: car.id, move, back },
          ...(typeof news !== "string" && { next: { button: "Dire au client qu'elle est prête", job: news.job } }),
        };
      }, step.task !== "GIVE_BACK");
    }
    case "WRITE_DATE":
      return onCar(step, context, { status: "CONFIRME", scheduledAt: { not: null } }, "Ce rendez-vous n'est pas confirmé.", (car) => write(car, "date", "Donner son horaire à"));
    case "WRITE_READY":
      return onCar(step, context, finished, "Le travail n'est pas noté terminé.", (car) => write(car, "ready", "Voiture prête, prévenir"));
    case "WRITE_REVIEW":
      return onCar(step, context, { status: "TERMINE" }, "Le travail n'est pas noté terminé.", (car) => write(car, "review", "Demander un avis à"));
    case "INVOICE":
      return invoice(step, context);
    case "PAID":
      return paid(step, context);
    case "SEND_INVOICE":
      return onInvoice(step, context, {}, "Cette facture est annulée.", (found) =>
        !found.buyerEmail
          ? "Cette facture n'a pas d'adresse e-mail."
          : !isMailReady(found.site)
            ? `La boîte mail de ${SITE_LABEL[found.site]} n'est pas reliée.`
            : { title: `Envoyer la facture ${found.number}`, facts: [`${found.buyerName}, ${formatEuros(found.totalCents)}`, `Un mail part à ${found.buyerEmail}`], button: "Envoyer", job: { do: "send", id: found.id } },
      );
    case "ORDER_READY":
      return orderReady(step, context);
    case "STOCK_SET":
    case "STOCK_ADD":
    case "STOCK_REMOVE":
      return stock(step, context);
    case "PRICE":
      return price(step, context);
    case "NONE":
      return say(HELP);
  }
}

/** Le modèle a compris la demande ; ici on la vérifie contre la phrase et la base, puis on prépare. Rien n'est écrit. */
export async function prepare(steps: Step[], context: Omit<Context, "willBeDone" | "isOnlyInvoice" | "isOnlyPayment">): Promise<Part[]> {
  if (!steps.length) return [say(HELP)];
  let who = "";
  // « Elle est finie, préviens-le » : la suite parle de la même voiture.
  const named = steps.slice(0, 5).map((step) => {
    who = (step.task === "ADD_CAR" && step.name) || step.who || who;
    return { ...step, who: step.task === "DAY" ? "" : who };
  });
  // « la Clio de Martin » puis « Martin » : la même personne.
  const isSame = (one: Step, other: Step) => {
    const [short, long] = [searchWords(one.who), searchWords(other.who)].sort((a, b) => a.length - b.length);
    return short.every((word) => long.includes(word));
  };
  const billed = named.filter(({ task }) => task === "INVOICE");
  // La facture part et se note payée d'elle-même. Cherchée à part, « envoie-la » trouverait une ancienne.
  const isInBill = (step: Step) => (step.task === "PAID" || step.task === "SEND_INVOICE") && billed.some((bill) => isSame(bill, step));
  // Pareil pour l'horaire : écrit avant le déplacement, le mail donnerait l'ancien.
  const isInMove = (step: Step, index: number) =>
    step.task === "WRITE_DATE" && named.slice(0, index).some((before) => ["MOVE_CAR", "ADD_CAR", "CONFIRM"].includes(before.task) && isSame(before, step));
  // « Accepte, mais à 14 h » : le déplacement accepte déjà. Confirmer d'abord enverrait l'ancienne heure.
  const isMoved = (step: Step) => step.task === "CONFIRM" && named.some((other) => other.task === "MOVE_CAR" && isSame(other, step));
  const wanted = named.filter((step, index) => !isInBill(step) && !isMoved(step) && !isInMove(step, index)).map((step) =>
    step.task === "INVOICE" ? { ...step, method: step.method || (named.find((other) => other.task === "PAID" && isSame(other, step))?.method ?? "") } : step,
  );
  const parts = await Promise.all(
    wanted.map((step, index) => {
      const willBeDone = wanted.slice(0, index).some((before) => (before.task === "FINISH" || before.task === "INVOICE") && isSame(before, step));
      return answer(step, { ...context, willBeDone, isOnlyInvoice: billed.length === 1, isOnlyPayment: wanted.filter(({ task }) => task === "PAID").length === 1 });
    }),
  );
  // Demandé plus loin dans la phrase, inutile de le proposer en plus.
  return !wanted.some(({ task }) => task === "WRITE_READY") ? parts : parts.map((part) => (part.kind === "act" && part.proposal.job.do === "car" ? { ...part, proposal: { ...part.proposal, next: undefined } } : part));
}
