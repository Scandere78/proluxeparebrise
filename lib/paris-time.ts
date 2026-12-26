/** L'atelier vit à l'heure de Paris, le serveur en UTC : ces deux fonctions font le pont. */
const parts = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris",
  dateStyle: "short",
  timeStyle: "medium",
});

/** Date → « 2026-07-14T09:30 », pour un champ datetime-local. */
export const toParisInput = (date: Date) => parts.format(date).replace(" ", "T").slice(0, 16);

/** « 2026-07-14T09:30 » saisi à Paris → instant exact, heure d'été comprise. */
export function fromParisInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const asUtc = new Date(`${value}:00Z`);
  if (Number.isNaN(asUtc.getTime())) return null;
  const offset = (at: Date) => new Date(`${parts.format(at).replace(" ", "T")}Z`).getTime() - at.getTime();
  const guess = new Date(asUtc.getTime() - offset(asUtc));
  return new Date(asUtc.getTime() - offset(guess));
}

/** Début et fin de la journée en cours, à Paris. */
export function parisBounds(now = new Date()) {
  const today = toParisInput(now).slice(0, 10);
  const next = new Date(`${today}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return {
    dayStart: fromParisInput(`${today}T00:00`)!,
    dayEnd: fromParisInput(`${next.toISOString().slice(0, 10)}T00:00`)!,
  };
}
