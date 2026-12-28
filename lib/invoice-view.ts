import { formatEuros } from "@/lib/format";
import { invoiceTotals, lineTotal, netUnit, VAT_RATE, type InvoiceLine } from "@/lib/invoice-math";
import type { IssuerData } from "@/lib/invoice-schemas";

export type InvoiceContent = {
  isCredit: boolean;
  /** Vide tant que la facture n'est pas créée : le numéro ne se réserve pas. */
  number: string;
  issuedAt: Date;
  serviceDate: Date | null;
  seller: IssuerData;
  buyer: {
    name: string;
    address: string;
    code: string;
    siren: string;
    vehicle: string;
    plate: string;
    vin: string;
    firstRegistration: string;
  };
  paymentMethod: string;
  depositCents: number;
  lines: InvoiceLine[];
};

const shortDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeZone: "Europe/Paris" });
const day = (date: Date) => shortDate.format(date);

/** « 91,67 » : dans les tableaux, seul le net à payer porte le signe euro. */
const amount = (cents: number) => formatEuros(cents).replace(/\s*€/, "");
const quantity = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, useGrouping: false });

/** La rue puis la ville, comme sur une enveloppe. */
const addressLines = (address: string) => address.split(/,\s*(?=\d{5}\b)/).filter(Boolean);

function registration({ siret, siren, ape, rcs, vatExempt, vatNumber, capital }: IssuerData) {
  return [
    siret ? `SIRET ${siret}` : `SIREN ${siren}`,
    ape && `APE ${ape}`,
    rcs && (/\d/.test(rcs) ? rcs : `${rcs} ${siren}`),
    !vatExempt && `TVA intracom ${vatNumber}`,
    capital && `capital ${capital.replace(/\s/g, "\u00a0")}`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Tout ce que la facture écrit, une seule fois pour l'écran et pour le PDF. */
export function invoiceView(invoice: InvoiceContent) {
  const { isCredit, issuedAt, serviceDate, seller, buyer, lines, depositCents } = invoice;
  const { vatExempt } = seller;
  const totals = invoiceTotals(lines, vatExempt);
  const due = totals.totalCents - depositCents;
  return {
    title: isCredit ? "Avoir" : "Facture",
    seller: {
      name: seller.legalName.startsWith(seller.legalForm) ? seller.legalName : `${seller.legalForm} ${seller.legalName}`,
      lines: [
        ...addressLines(seller.headOffice),
        seller.phone && `Tél : ${seller.phone}`,
        seller.email && `E-mail : ${seller.email}`,
      ].filter(Boolean),
    },
    buyer: { name: buyer.name, lines: addressLines(buyer.address) },
    meta: [
      { label: "Numéro", value: invoice.number },
      { label: "Date", value: day(issuedAt) },
      { label: "Code client", value: buyer.code },
      { label: "Date échéance", value: isCredit ? "" : day(issuedAt) },
      { label: "Mode de règlement", value: invoice.paymentMethod },
      { label: "SIREN client", value: buyer.siren },
    ],
    vehicle: [
      buyer.vehicle,
      buyer.firstRegistration && `Mise en circulation ${buyer.firstRegistration.split("-").reverse().join("/")}`,
      buyer.plate && `Immatriculation ${buyer.plate}`,
      buyer.vin && `VIN ${buyer.vin}`,
    ].filter(Boolean),
    lines: lines.map((line) => ({
      code: line.code ?? "",
      label: line.label,
      quantity: quantity.format(line.quantity),
      net: amount(netUnit(line.unitCents, vatExempt)),
      unit: amount(line.unitCents),
      total: amount(lineTotal(line)),
      vat: vatExempt ? "" : `${VAT_RATE},00`,
    })),
    note: isCredit ? "" : seller.invoiceNote,
    legal: [
      serviceDate && `Vente ou prestation du ${day(serviceDate)}.`,
      !isCredit && `${seller.paymentTerms}. Pas d'escompte pour paiement anticipé.`,
      !isCredit &&
        `En cas de retard : pénalités au taux de trois fois l'intérêt légal${buyer.siren ? ", et indemnité forfaitaire de 40 € pour frais de recouvrement" : ""}.`,
      vatExempt && "TVA non applicable, art. 293 B du code général des impôts.",
      seller.insurance && `Assurance professionnelle : ${seller.insurance}.`,
    ].filter((line) => typeof line === "string" && line !== "") as string[],
    vat: vatExempt ? null : { rate: `${VAT_RATE},00`, net: amount(totals.netCents), amount: amount(totals.vatCents) },
    sums: [
      ...(vatExempt
        ? []
        : [
            { label: "Total HT", value: amount(totals.netCents) },
            { label: "Total TVA", value: amount(totals.vatCents) },
          ]),
      { label: vatExempt ? "Total" : "Total TTC", value: amount(totals.totalCents) },
      ...(isCredit ? [] : [{ label: "Acomptes", value: amount(depositCents) }]),
    ],
    due: { label: isCredit ? "Total de l'avoir" : "Net à payer", value: formatEuros(due) },
    registration: registration(seller),
  };
}
