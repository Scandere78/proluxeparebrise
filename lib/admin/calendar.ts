import { fromParisInput, toParisInput } from "@/lib/paris-time";

const shift = (day: string, count: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};

/** Les sept jours, lundi en premier, de la semaine qui contient ce jour. */
export function weekOf(value: string | undefined, now = new Date()) {
  const today = toParisInput(now).slice(0, 10);
  const valid = value && /^20\d{2}-\d{2}-\d{2}$/.test(value) && fromParisInput(`${value}T12:00`);
  const day = valid && toParisInput(valid).startsWith(value) ? value : today;
  const weekday = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monday = shift(day, -weekday);
  return {
    today,
    days: Array.from({ length: 7 }, (_, index) => shift(monday, index)),
    previous: shift(monday, -7),
    next: shift(monday, 7),
    start: fromParisInput(`${monday}T00:00`)!,
    end: fromParisInput(`${shift(monday, 7)}T00:00`)!,
  };
}

/** Le jour demandé, ou aujourd'hui s'il est absent ou illisible, avec ses voisins. */
export function dayNear(value: string | undefined, now = new Date()) {
  const today = toParisInput(now).slice(0, 10);
  const { days } = weekOf(value, now);
  const date = value && days.includes(value) ? value : today;
  return { date, isToday: date === today, previous: shift(date, -1), next: shift(date, 1) };
}

/** Minutes depuis minuit d'un horaire « 2026-12-26T10:00 ». */
export const minutesOf = (at: string) => Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16));

type Slot = { at: string; durationMin: number };
export type Placed<T> = { item: T; startMin: number; endMin: number; column: number; columns: number };

/** Met côte à côte les voitures qui se chevauchent, comme dans un agenda. */
export function placeDay<T extends Slot>(items: T[]): Placed<T>[] {
  const placed: Placed<T>[] = items
    .map((item) => {
      const startMin = minutesOf(item.at);
      return { item, startMin, endMin: startMin + item.durationMin, column: 0, columns: 1 };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  let group: Placed<T>[] = [];
  let groupEnd = -1;
  const close = () => {
    const columns = Math.max(0, ...group.map((slot) => slot.column)) + 1;
    for (const slot of group) slot.columns = columns;
    group = [];
  };
  for (const slot of placed) {
    if (slot.startMin >= groupEnd) close();
    const busy = new Set(group.filter((other) => other.endMin > slot.startMin).map((other) => other.column));
    while (busy.has(slot.column)) slot.column++;
    group.push(slot);
    groupEnd = Math.max(groupEnd, slot.endMin);
  }
  close();
  return placed;
}

/** « 9 h », « 14 h 30 ». */
export const clockOf = (at: string) => at.slice(11).replace(":", " h ").replace(" h 00", " h").replace(/^0(?=\d)/, "");
/** La même, à partir d'une date et à l'heure de Paris. */
export const clock = (date: Date) => clockOf(toParisInput(date));

/** Décale un horaire « 2026-12-26T10:00 » d'un nombre de jours et de minutes, sans changer de jour par débordement. */
export function shiftSlot(at: string, days: number, minutes: number) {
  const total = Math.min(23 * 60 + 45, Math.max(0, minutesOf(at) + minutes));
  return `${shift(at.slice(0, 10), days)}T${slotTime(total)}`;
}

export const slotTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** « 45 min », « 1 h 30 ». */
export const spell = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""}` : `${rest} min`;
};
