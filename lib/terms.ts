import { isHoliday } from "@/lib/holidays";

/** À changer à chaque modification des conditions de vente : la commande garde la version acceptée. */
export const TERMS_VERSION = "2026-12-28";

export const WITHDRAW_DAYS = 14;

type Sale = { paidAt: Date | null; refundedAt: Date | null; withdrawalDue: boolean; pickedUpAt: Date | null };

export const isPaid = ({ paidAt, refundedAt }: Pick<Sale, "paidAt" | "refundedAt">) => paidAt !== null && refundedAt === null;

/** Dernier instant pour renoncer : quatorze jours pleins après le retrait, puis la fin de cette journée-là. */
export function withdrawalEnd(pickedUpAt: Date) {
  const end = new Date(pickedUpAt);
  end.setUTCDate(end.getUTCDate() + WITHDRAW_DAYS + 1);
  end.setUTCHours(0, 0, 0, 0);
  // Un délai qui finit un samedi, un dimanche ou un jour férié court jusqu'au premier jour ouvrable (L221-19).
  const lastDay = () => new Date(end.getTime() - 86_400_000);
  while ([0, 6].includes(lastDay().getUTCDay()) || isHoliday(lastDay().toISOString().slice(0, 10))) end.setUTCDate(end.getUTCDate() + 1);
  return end;
}

/** Avant le retrait, le délai n'a pas commencé. Deux pneus rendus et remboursés n'empêchent pas de rendre les autres. */
export const canWithdraw = (sale: Sale, now = new Date()) =>
  isPaid(sale) && !sale.withdrawalDue && (!sale.pickedUpAt || now < withdrawalEnd(sale.pickedUpAt));
