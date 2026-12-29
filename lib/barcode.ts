/** Une douchette réglée en clavier américain tape les chiffres de la rangée du haut d'un clavier français. */
const AZERTY_DIGITS: Record<string, string> = {
  "&": "1", "é": "2", '"': "3", "'": "4", "(": "5", "-": "6", "è": "7", _: "8", "ç": "9", "à": "0",
};

const checkDigit = (digits: string) => {
  const sum = [...digits].reverse().reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 1 : 3), 0);
  return String((10 - (sum % 10)) % 10);
};

const isChecked = (code: string) => /^\d+$/.test(code) && checkDigit(code.slice(0, -1)) === code.slice(-1);

/** Une seule écriture par code, qu'il vienne de la douchette, de l'appareil photo ou du clavier. */
export function readCode(raw: string) {
  let code = raw.replace(/[\p{Cc}\u2028\u2029]/gu, "").trim().slice(0, 80);
  if (code.length >= 8 && [...code].every((char) => char in AZERTY_DIGITS)) code = [...code].map((char) => AZERTY_DIGITS[char]).join("");
  if (/^[\d ]+$/.test(code)) code = code.replace(/ /g, "");
  // Le code américain à douze chiffres est un EAN-13 dont le premier zéro n'est pas lu partout.
  return code.length === 12 && isChecked(code) ? `0${code}` : code;
}

/** EAN-8, EAN-13 ou carton : ce qu'on trouve imprimé sur une boîte. */
export const isProductBarcode = (code: string) => /^(\d{8}|\d{13}|\d{14})$/.test(code) && isChecked(code);

/** Les EAN qui commencent par 29 sont réservés à l'usage interne d'un magasin : aucune boîte ne peut porter le même. */
const SPOT_PREFIX = "29";

export function spotBarcode(number: number) {
  const digits = SPOT_PREFIX + String(number).padStart(10, "0");
  return digits + checkDigit(digits);
}

export function spotNumber(code: string) {
  if (code.length !== 13 || !code.startsWith(SPOT_PREFIX) || !isChecked(code)) return null;
  const number = Number(code.slice(2, 12));
  return number <= 2_147_483_647 ? number : null;
}

/** « a 3 » et « A3 » désignent la même étagère, « OC 90 » et « oc-90 » la même référence. */
export const compact = (text: string) => text.replace(/[^a-z0-9]/gi, "").toUpperCase();

export const spotCode = (spot: { cabinet: string; shelf: number }) => `${spot.cabinet}${spot.shelf}`;

const LEFT = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
const invert = (bits: string) => bits.replace(/[01]/g, (bit) => (bit === "0" ? "1" : "0"));

/** Les 95 barres d'un EAN-13 : 1 pour une barre noire, 0 pour un vide. */
export function ean13Modules(code: string) {
  const digits = [...code].map(Number);
  const parity = PARITY[digits[0]];
  const left = digits.slice(1, 7).map((digit, index) => {
    const bits = LEFT[digit];
    return parity[index] === "L" ? bits : [...invert(bits)].reverse().join("");
  });
  const right = digits.slice(7).map((digit) => invert(LEFT[digit]));
  return `101${left.join("")}01010${right.join("")}101`;
}
