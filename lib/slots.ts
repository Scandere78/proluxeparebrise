import { minutesOf, slotTime } from "@/lib/admin/calendar";
import { isHoliday } from "@/lib/holidays";
import { fromParisInput, toParisInput } from "@/lib/paris-time";
import type { SettingsData } from "@/lib/validation";

/** Un départ toutes les demi-heures. */
const STEP_MIN = 30;
/** Le garage doit avoir le temps de voir la demande arriver. */
const NOTICE_MS = 2 * 60 * 60_000;
export const HORIZON_DAYS = 28;

export type Busy = { start: Date; durationMin: number };
export type OpenDay = { day: string; times: string[] };
type Opening = Pick<SettingsData, "hours" | "bays" | "closedDays" | "openHolidays">;

const addDays = (day: string, count: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};

/** Le plus de voitures présentes au même instant pendant ce créneau. */
function crowd(start: number, end: number, busy: { from: number; to: number }[]) {
  const during = busy.filter(({ from, to }) => from < end && to > start);
  // La foule ne grossit qu'à l'arrivée d'une voiture : il suffit de compter à ces instants-là.
  const arrivals = [start, ...during.map(({ from }) => from).filter((from) => from > start)];
  return Math.max(...arrivals.map((at) => during.filter(({ from, to }) => from <= at && to > at).length));
}

/** Les heures encore libres d'un jour, au format « 09:30 ». */
export function freeTimes(day: string, durationMin: number, { hours, bays, closedDays, openHolidays }: Opening, busy: Busy[], now: Date) {
  const slot = hours[(new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7];
  if (!slot || closedDays.includes(day) || (!openHolidays && isHoliday(day))) return [];
  const at = (time: string) => minutesOf(`${day}T${time}`);
  const taken = busy.map(({ start, durationMin: length }) => ({ from: start.getTime(), to: start.getTime() + length * 60_000 }));
  const times: string[] = [];
  for (let minute = Math.ceil(at(slot.open) / STEP_MIN) * STEP_MIN; minute + durationMin <= at(slot.close); minute += STEP_MIN) {
    if (slot.pause && minute < at(slot.pause.to) && minute + durationMin > at(slot.pause.from)) continue;
    const time = slotTime(minute);
    const start = fromParisInput(`${day}T${time}`)!.getTime();
    if (start < now.getTime() + NOTICE_MS) continue;
    if (crowd(start, start + durationMin * 60_000, taken) < bays) times.push(time);
  }
  return times;
}

/** Tous les jours qui ont encore une place, dans les quatre semaines. */
export function openDays(durationMin: number, opening: Opening, busy: Busy[], now = new Date()): OpenDay[] {
  const today = toParisInput(now).slice(0, 10);
  return Array.from({ length: HORIZON_DAYS }, (_, index) => addDays(today, index))
    .map((day) => ({ day, times: freeTimes(day, durationMin, opening, busy, now) }))
    .filter(({ times }) => times.length > 0);
}
