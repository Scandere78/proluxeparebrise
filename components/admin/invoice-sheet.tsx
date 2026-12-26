import Image from "next/image";
import { formatEuros } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";
import { invoiceTotals, lineTotal, netUnit, VAT_RATE, type InvoiceLine } from "@/lib/invoice-math";
import type { IssuerData } from "@/lib/invoice-schemas";
import { SITES } from "@/lib/sites";

const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

type Props = {
  site: Site;
  isCredit?: boolean;
  /** Vide tant que la facture n'est pas créée : le numéro ne se réserve pas. */
  number?: string;
  issuedAt: Date;
  serviceDate: Date | null;
  seller: IssuerData;
  buyer: { name: string; address: string; siren: string; vehicle: string; plate: string };
  lines: InvoiceLine[];
};

/** La facture à l'écran, au même dessin que le PDF (lib/invoice-pdf.tsx) : les deux changent ensemble. */
export function InvoiceSheet({ site, isCredit = false, number, issuedAt, serviceDate, seller, buyer, lines }: Props) {
  const totals = invoiceTotals(lines, seller.vatExempt);
  const vehicle = [buyer.vehicle, buyer.plate].filter(Boolean).join(", ");
  return (
    <div data-site-color={site} className="sheet">
      <div className="sheet-page">
        <header className="sheet-head">
          <Image {...SITES[site].logo} alt={SITES[site].name} sizes="96px" className="sheet-logo" />
          <div>
            <p className="sheet-title">{isCredit ? "Avoir" : "Facture"}</p>
            <p>{number ?? "Numéro donné à la création"}</p>
          </div>
        </header>
        <div className="sheet-body">
          <div className="sheet-parties">
            <div>
              <b>{seller.legalName}</b>
              <p>{seller.headOffice}</p>
              <p>SIREN {seller.siren}</p>
              {!seller.vatExempt && <p>TVA {seller.vatNumber}</p>}
            </div>
            <div>
              <b className={buyer.name ? "" : "sheet-empty"}>{buyer.name || "Nom du client"}</b>
              {buyer.address && <p>{buyer.address}</p>}
              {buyer.siren && <p>SIREN {buyer.siren}</p>}
              {vehicle && <p>{vehicle}</p>}
            </div>
          </div>
          <p className="sheet-dates">
            Émis{isCredit ? "" : "e"} le {longDate.format(issuedAt)}
            {serviceDate && `, prestation ou vente du ${longDate.format(serviceDate)}`}
          </p>
          <table>
            <thead>
              <tr>
                <th>Désignation</th>
                <th>Qté</th>
                <th>{seller.vatExempt ? "Prix unitaire" : "Prix unit. HT"}</th>
                <th>{seller.vatExempt ? "Total" : "Total TTC"}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={index}>
                  <td className={line.label ? "" : "sheet-empty"}>{line.label || "Désignation"}</td>
                  <td>{String(line.quantity).replace(".", ",")}</td>
                  <td>{formatEuros(netUnit(line.unitCents, seller.vatExempt))}</td>
                  <td>{formatEuros(lineTotal(line))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl>
            {!seller.vatExempt && (
              <>
                <div>
                  <dt>Total HT</dt>
                  <dd>{formatEuros(totals.netCents)}</dd>
                </div>
                <div>
                  <dt>TVA {VAT_RATE} %</dt>
                  <dd>{formatEuros(totals.vatCents)}</dd>
                </div>
              </>
            )}
            <div className="sheet-total">
              <dt>{isCredit ? "Total de l'avoir" : seller.vatExempt ? "Total à payer" : "Total TTC"}</dt>
              <dd>{formatEuros(totals.totalCents)}</dd>
            </div>
          </dl>
          {seller.vatExempt && <p>TVA non applicable, art. 293 B du code général des impôts</p>}
        </div>
      </div>
    </div>
  );
}
