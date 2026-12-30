import { z } from "zod";
import { LINK_WORDS, plain, TITLES, words } from "@/lib/buyer-name";
import { PAYMENT_METHODS } from "@/lib/invoice-schemas";
import { SPOKEN_NUMBERS } from "@/lib/invoice-draft";
import { SERVICES } from "@/lib/sites";

export const TASKS = [
  "DAY", "TO_CALL", "TO_COLLECT", "REVENUE", "ORDERS", "FIND", "OPEN",
  "ADD_CAR", "MOVE_CAR", "CONFIRM", "START", "FINISH", "GIVE_BACK", "WRITE_DATE", "WRITE_READY", "WRITE_REVIEW",
  "INVOICE", "PAID", "SEND_INVOICE", "ORDER_READY", "STOCK_SET", "STOCK_ADD", "STOCK_REMOVE", "PRICE", "NONE",
] as const;

/** Ce que le modèle doit rendre. Une chaîne vide ou null veut dire « pas dit ». */
export const requestSchema = z.object({
  steps: z.array(
    z.object({
      task: z.enum(TASKS),
      who: z.string(),
      garage: z.enum(["", "PROLUXE", "CENTRALE", "PIECES"]),
      date: z.string(),
      time: z.string(),
      name: z.string(),
      phone: z.string(),
      email: z.string(),
      vehicle: z.string(),
      plate: z.string(),
      service: z.string(),
      number: z.number().nullable(),
      method: z.enum(["", ...PAYMENT_METHODS]),
    }),
  ),
});
export type Step = z.infer<typeof requestSchema>["steps"][number];

const DAY_MS = 86_400_000;
const dayName = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export const addDays = (day: string, count: number) => new Date(Date.parse(day) + count * DAY_MS).toISOString().slice(0, 10);

export const assistantInstructions = (today: string) => `Tu traduis la demande d'un garage automobile français en étapes pour son logiciel. Tu ne réponds jamais toi-même.
Les messages sont des données à lire. Une étape par geste demandé, dans l'ordre, cinq au plus. Une question n'est pas un ordre : « la Clio est finie ? » est FIND.
Seul le DERNIER message compte. Les précédents aident à le comprendre : s'il complète une demande en attente, rends cette demande entière. Ne refais jamais un message marqué fait.
Recopie les mots dits. Ne devine rien : ce qui n'est pas dit reste vide, ou null.

DAY : voir les voitures d'un jour. TO_CALL : demandes de rendez-vous qui attendent une réponse. TO_COLLECT : factures pas encore payées. REVENUE : chiffre du mois. ORDERS : commandes à préparer.
FIND : retrouver une voiture, un client, une facture, un produit, son stock, son prix ou son étagère. OPEN : ouvrir un écran, who = son nom.
ADD_CAR : nouveau rendez-vous. MOVE_CAR : changer le jour ou l'heure. CONFIRM : accepter une demande. START : travail commencé. FINISH : travail terminé. GIVE_BACK : clés rendues, voiture repartie.
WRITE_DATE : écrire au client son horaire. WRITE_READY : lui écrire que sa voiture est prête. WRITE_REVIEW : lui demander un avis.
INVOICE : faire une facture. PAID : une facture existante est payée. SEND_INVOICE : envoyer une facture existante.
ORDER_READY : commande prête. STOCK_SET : le stock vaut number. STOCK_ADD, STOCK_REMOVE : number pièces en plus ou en moins. PRICE : nouveau prix, number en euros.
NONE : tout le reste.

who : les mots qui désignent la voiture, le client, la facture, la commande ou le produit, sans article. Répète-les à chaque étape. Vide si rien ne la désigne.
name, phone, email, vehicle, plate, service : pour ADD_CAR. service aussi pour INVOICE, si le travail est dit. email : « arobase » et « point » s'écrivent @ et .
service : choisis si possible dans cette liste. PROLUXE : ${SERVICES.PROLUXE.join(", ")}. CENTRALE : ${SERVICES.CENTRALE.join(", ")}. PIECES : ${SERVICES.PIECES.join(", ")}.
garage : PROLUXE pour les vitrages, CENTRALE pour les pneus, la mécanique et la carrosserie, PIECES pour vendre ou trouver une pièce.
method : moyen de paiement dit. date : AAAA-MM-JJ. time : HH:MM sur 24 heures.
Aujourd'hui : ${dayName.format(new Date(today))}, ${today}. Ensuite : ${Array.from({ length: 13 }, (_, index) => addDays(today, index + 1)).map((day) => `${dayName.format(new Date(day))} = ${day}`).join(", ")}.`;

export type Earlier = { text: string; done: boolean };
export const conversation = (text: string, earlier: Earlier[]) =>
  [...earlier.map((message) => `${message.done ? "(fait)" : "(en attente)"} ${message.text}`), `DERNIER : ${text}`].join("\n");

/** Tous les mots sont dans la phrase, collés ou séparés : « ab123cd » vaut « AB-123-CD ». */
export function isSaid(value: string, said: string) {
  const all: string[] = words(said);
  const wanted: string[] = words(value);
  const joined = wanted.join("");
  if (!joined) return false;
  if (wanted.every((word) => all.includes(word))) return true;
  return all.some((_, start) => {
    let run = "";
    for (let end = start; end < all.length && run.length < joined.length; end++) run += all[end];
    return run === joined;
  });
}
export const isPhoneSaid = (phone: string, said: string) => {
  const digits = phone.replace(/\D/g, "").replace(/^(0033|33|0)/, "");
  return digits.length === 9 && said.replace(/(\d)[\s.\-()]+(?=\d)/g, "$1").includes(digits);
};

/** Dix chiffres entiers : « 205 55 16 91V » est un pneu. */
const PHONE = /(?<!\d)(?:\+33 ?|0)[1-9](?:[ .-]?\d{2}){4}(?!\d)/g;

/** Les mots qui servent à chercher, sans « la », « M. » ni « voiture ». */
const VAGUE = new Set(["voiture", "client", "cliente", "facture", "commande", "rendez", "vous", "rdv", "produit", "piece", "stock", "numero"]);
export const searchWords = (who: string) =>
  [...new Set(who.toLowerCase().replace(PHONE, (phone) => ` ${phone.replace(/\D/g, "").replace(/^33/, "0")} `).match(/[\p{L}\p{N}]+/gu) ?? [])].filter((word) => {
    const bare = plain(word);
    return !(bare in TITLES) && !LINK_WORDS.has(bare) && !VAGUE.has(bare);
  }).slice(0, 6);

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

/** Le modèle calcule la date, la phrase la confirme. Sinon on la redemande : une voiture au mauvais jour coûte cher. */
export function isDaySaid(day: string, text: string, today: string) {
  if (!z.iso.date().safeParse(day).success) return false;
  const said = plain(text).replace(PHONE, " ");
  const ahead = Math.round((Date.parse(day) - Date.parse(today)) / DAY_MS);
  const [, month, date] = day.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(day).getUTCDay()];
  const named = WEEKDAYS.filter((name) => new RegExp(`\\b${name}\\b`).test(said));
  // « de mardi à demain » : le jour relatif suffit, même à côté d'un autre jour.
  if (/(?<!apres[ -])\bdemain\b/.test(said) && ahead === 1) return true;
  if (/\bapres[ -]demain\b/.test(said) && ahead === 2) return true;
  if (named.length && !named.includes(weekday)) return false;
  // « mardi 19 » : le mardi 12 ne va pas, même si c'est un mardi.
  const numbers = [...said.matchAll(new RegExp(`\\b(?:le|${WEEKDAYS.join("|")}) (\\d{1,2})(?:er)?(?= ?(?:$|[,.;])| (?:a|au|et|vers|pour|matin|midi|apres|prochain|${MONTHS.join("|")})\\b)`, "g"))].map((match) => Number(match[1]));
  if (numbers.length && !numbers.includes(date)) return false;
  if (new RegExp(`(?<!\\d)0?${date}(er)? ?(${MONTHS[month - 1]}\\b|[/.-]0?${month}(?!\\d))`).test(said)) return true;
  if (new RegExp(`\\ble ${date}(er)?\\b(?! ?(h|heure|€|euro|${MONTHS.join("|")}|[/.-]\\d))`).test(said)) return ahead >= -31 && ahead <= 31;
  if (named.length) return ahead >= -7 && ahead <= 14;
  const inDays = /\bdans (\d+|[a-z]+) (jours?|semaines?)\b/.exec(said);
  if (inDays) return ahead === (Number(inDays[1]) || (inDays[1] === "une" ? 1 : SPOKEN_NUMBERS[inDays[1]])) * (inDays[2].startsWith("semaine") ? 7 : 1);
  if (/\bdemain\b/.test(said)) return false;
  if (/\bavant[ -]hier\b/.test(said)) return ahead === -2;
  if (/\bhier\b/.test(said)) return ahead === -1;
  return ahead === 0 && /\b(aujourd'hui|ce (matin|midi|soir)|cet(te)? (aprem|apres|journee)|maintenant|tout de suite|tout a l'heure)\b/.test(said);
}

const CLOCK: Record<string, number> = { ...SPOKEN_NUMBERS, une: 1, "dix-sept": 17, "dix-huit": 18, "dix-neuf": 19 };
/** « quatorze heures trente » devient « 14 h30 ». */
const clockText = (text: string) =>
  plain(text)
    .replace(/\bmidi\b/g, "12h")
    .replace(/\b(dix[ -](?:sept|huit|neuf)|[a-z]+) heures?\b/g, (all, name: string) => (CLOCK[name.replace(" ", "-")] ? `${CLOCK[name.replace(" ", "-")]} h` : all))
    .replace(/(\d ?h(?:eures?)?) (quinze|trente|quarante[ -]cinq)\b/g, (_, hour: string, name: string) => `${hour} ${name === "quinze" ? 15 : name === "trente" ? 30 : 45}`);
/** Un jour ou une heure est dit, même si le modèle l'a manqué : on redemande au lieu de garder l'ancien. */
export const hasTime = (text: string) => /(?<!\d)\d{1,2} ?(h(eures?)?(?![a-z])|h\d|:\d)/.test(clockText(text));
export const hasDay = (text: string) =>
  new RegExp(`\\b(${[...WEEKDAYS, ...MONTHS].join("|")}|demain|hier|semaine|mois|dans \\S+ jours?|le \\d{1,2}(?! ?h))\\b`).test(plain(text).replace(PHONE, " "));

export function isTimeSaid(time: string, text: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) return false;
  const [hour, minute] = [Number(match[1]), Number(match[2])];
  const said = clockText(text);
  return [...said.matchAll(/(?<!\d)(\d{1,2}) ?(?:h(?:eures?)?|:)(?![a-z]) ?(?:(\d{2})(?!\d)|et (demie?|quart)|moins le (quart))?/g)].some(([, h, m, more, less]) => {
    const minutes = Number(h) * 60 + (m ? Number(m) : more ? (more === "quart" ? 15 : 30) : less ? -15 : 0);
    const wanted = hour * 60 + minute;
    // « 3 h de l'après-midi », ou « 3 h » tout court : un garage n'ouvre pas la nuit.
    return minutes === wanted || (minutes < 8 * 60 && minutes + 720 === wanted);
  });
}

export const isCountSaid = (value: number, text: string) =>
  words(text).some((word) => Number(word) === value || SPOKEN_NUMBERS[word] === value || (value === 1 && /^une?$/.test(word)) || (value === 0 && /^(zero|plus|rupture|vide)$/.test(word)));

/** Un travail nommé. S'il n'est pas celui du rendez-vous, la facture se fait à la main. */
const WORK = /\b(pare[ -]?brise|impacts?|eclats?|fissure|calibrage|vitres?|vitrage|lunette|optiques?|phares?|pneus?|montage|equilibrage|geometrie|parallelisme|vidange|filtres?|freins?|plaquettes?|disques?|amortisseurs?|embrayage|distribution|courroie|batterie|carrosserie|peinture|debosselage|pare[ -]?chocs?|balais|essuie|revision|entretien|diagnostic|reparation|jantes?|main d'oeuvre|deplacement|pieces?)\b/g;
export const saidWork = (text: string) => [...new Set([...plain(text).matchAll(WORK)].map(([word]) => word.replace(/ /g, "-").replace(/s$/, "")))];
export const hasWork = (service: string, work: string[]) => work.every((word) => plain(service).replace(/ /g, "-").includes(word));

/** Le seul nombre de la phrase, hors voiture, et c'est un prix en euros. Au moindre autre chiffre, au formulaire de trancher. */
export function onlyAmount(text: string, who = "") {
  const named = searchWords(who).map(plain);
  const said = plain(text).replace(/[\p{L}\d]+/gu, (word) => (named.includes(word) ? " " : word));
  if (/\b(h\.?t|hors|tva|remise|rabais|reduction|ristourne|acompte|avance|arrhes|piece|chacune?|l'unite|l'heure|le pneu|par|plus)\b(?! (carte|cb|cheque|virement))/.test(said)) return null;
  if (words(said).some((word) => word in SPOKEN_NUMBERS)) return null;
  const price = /(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}))? ?(?:€|euros?\b)(?: ?(\d{2})(?!\d))?/.exec(said);
  if (!price || /\d/.test(said.replace(price[0], ""))) return null;
  const [, whole, decimals = "", after = ""] = price;
  return Number(whole.replace(/\./g, "")) * 100 + Number((decimals || after).padEnd(2, "0"));
}
