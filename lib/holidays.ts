const iso = (date: Date) => date.toISOString().slice(0, 10);

/** Dimanche de Pâques, algorithme de Meeus. */
function easter(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  return Date.UTC(year, month - 1, ((h + l - 7 * m + 114) % 31) + 1);
}

/** Les onze jours fériés de France métropolitaine, au format « 2027-05-01 ». */
export function isHoliday(day: string) {
  const year = Number(day.slice(0, 4));
  if (["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"].includes(day.slice(5))) return true;
  // Lundi de Pâques, Ascension, lundi de Pentecôte.
  return [1, 39, 50].some((after) => iso(new Date(easter(year) + after * 86_400_000)) === day);
}
