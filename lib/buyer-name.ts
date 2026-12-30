/** Minuscules, sans accents : « Payé » et « paye » se valent. */
export const plain = (value: string) =>
  value.toLowerCase().replace(/œ/g, "oe").replace(/’/g, "'").normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ");
export const words = (value: string) => plain(value).match(/[\p{L}\p{N}]+/gu) ?? [];

export const TITLES: Record<string, string> = {
  m: "monsieur", mr: "monsieur", monsieur: "monsieur", mme: "madame", madame: "madame", mlle: "mademoiselle", mademoiselle: "mademoiselle",
};
export const LINK_WORDS = new Set(["a", "au", "aux", "avec", "d", "de", "des", "du", "en", "et", "l", "la", "le", "les", "pour", "sur"]);
/** Trop communs pour dire que deux noms désignent le même client. */
const COMPANY_WORDS = new Set(["sarl", "sas", "sasu", "eurl", "sa", "sci", "ei", "societe", "garage", "auto", "ste"]);

const nameOnly = (value: string) => words(value).filter((word) => !(word in TITLES) && !LINK_WORDS.has(word) && !COMPANY_WORDS.has(word));

/** « M. Martin » et « Paul Martin » oui, « Paul Martin » et « Paul Durand » non : le nom le plus court est tout entier dans l'autre. */
export function sameBuyer(one: string, other: string) {
  const [short, long] = [nameOnly(one), nameOnly(other)].sort((a, b) => a.length - b.length);
  return short.length > 0 && short.every((word) => long.includes(word));
}
