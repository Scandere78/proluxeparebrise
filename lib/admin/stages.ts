/** Le parcours d'une voiture, du premier appel aux clés rendues. L'ordre est celui de l'atelier. */
export const STAGES = [
  { key: "call", label: "À rappeler", one: "À rappeler" },
  { key: "wait", label: "Attendues", one: "Attendue" },
  { key: "work", label: "En cours", one: "En cours" },
  { key: "bill", label: "À facturer", one: "À facturer" },
  { key: "send", label: "À envoyer", one: "Facture à envoyer" },
  { key: "return", label: "À rendre", one: "À rendre" },
] as const;

export type Stage = (typeof STAGES)[number]["key"];
export const stageLabel = (stage: Stage) => STAGES.find(({ key }) => key === stage)!.one;

type Car = {
  status: "NOUVEAU" | "CONFIRME" | "TERMINE" | "ANNULE";
  startedAt: Date | null;
  pickedUpAt: Date | null;
  /** Seulement la facture active, sans celles annulées par un avoir. */
  invoices: { sentAt: Date | null; handedAt: Date | null }[];
};

/** Où en est la voiture. Rien : elle est repartie, ou le rendez-vous est annulé. */
export function stageOf({ status, startedAt, pickedUpAt, invoices: [invoice] }: Car): Stage | null {
  if (status === "NOUVEAU") return "call";
  if (status === "CONFIRME") return startedAt ? "work" : "wait";
  if (status === "ANNULE" || pickedUpAt) return null;
  if (!invoice) return "bill";
  return invoice.sentAt || invoice.handedAt ? "return" : "send";
}
