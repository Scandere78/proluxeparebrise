import type { SettingsData } from "@/lib/validation";

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export const formatEuros = (cents: number) => euros.format(cents / 100);

const dateTime = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});
export const formatDateTime = (date: Date) => dateTime.format(date);

const day = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
/** Pour les dates sans heure (colonne DATE), lues en UTC. */
export const formatDay = (date: Date) => day.format(date);

export const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

const hour = (value: string) => value.replace(/^0/, "").replace(":", " h ").replace(" h 00", " h");

/** Regroupe les jours aux mêmes horaires : « Lundi au samedi, 10 h à 19 h ». */
export function summarizeHours(hours: SettingsData["hours"]) {
  const groups: { from: number; to: number; label: string }[] = [];
  hours.forEach((slot, index) => {
    const label = !slot
      ? "Fermé"
      : slot.pause
        ? `${hour(slot.open)} à ${hour(slot.pause.from)}, ${hour(slot.pause.to)} à ${hour(slot.close)}`
        : `${hour(slot.open)} à ${hour(slot.close)}`;
    const last = groups.at(-1);
    if (last?.label === label) last.to = index;
    else groups.push({ from: index, to: index, label });
  });
  return groups.map(({ from, to, label }) => ({
    days: from === to ? DAYS[from] : `${DAYS[from]} au ${DAYS[to].toLowerCase()}`,
    label,
  }));
}

export const telHref = (phone: string) => `tel:${phone.replace(/\s/g, "")}`;

export const SEASON_LABEL = { ETE: "Été", HIVER: "Hiver", QUATRE_SAISONS: "4 saisons" } as const;

export function tyreSize(p: { width: number | null; height: number | null; diameter: number | null }) {
  return p.width && p.height && p.diameter ? `${p.width}/${p.height} R${p.diameter}` : null;
}

/** Marque, nom et taille : deux pneus du même nom ne se confondent ni à la réservation ni sur la facture. */
export const productLabel = (
  p: { brand: string; name: string; loadSpeed: string } & Parameters<typeof tyreSize>[0],
) => [p.brand, p.name, tyreSize(p), p.loadSpeed].filter(Boolean).join(" ").slice(0, 200);

export function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
