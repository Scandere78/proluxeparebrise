import Image from "next/image";
import type { Site } from "@/lib/generated/prisma/enums";
import { invoiceView, type InvoiceContent } from "@/lib/invoice-view";
import { SITES } from "@/lib/sites";

/** La facture à l'écran, au même dessin que le PDF (lib/invoice-pdf.tsx) : les deux changent ensemble. */
export function InvoiceSheet({ site, ...invoice }: InvoiceContent & { site: Site }) {
  const view = invoiceView(invoice);
  return (
    <div data-site-color={site} className="sheet">
      <div className="sheet-page">
        <header className="sheet-head">
          <div>
            <b>{view.seller.name}</b>
            {view.seller.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          <Image {...SITES[site].logo} alt={SITES[site].name} sizes="140px" />
        </header>
        <div className="sheet-buyer">
          <b className={view.buyer.name ? "" : "sheet-empty"}>{view.buyer.name || "Nom du client"}</b>
          {view.buyer.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>

        <p className="sheet-title">{view.title}</p>

        <dl className="sheet-meta">
          {view.meta.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || (label === "Numéro" ? "À la création" : "\u00a0")}</dd>
            </div>
          ))}
        </dl>

        <table className="sheet-lines">
          <thead>
            <tr>
              <th>Code</th>
              <th>Description</th>
              <th>Qté</th>
              <th>P.U. HT</th>
              <th>P.U. TTC</th>
              <th>Montant TTC</th>
              <th>TVA</th>
            </tr>
          </thead>
          <tbody>
            {view.vehicle.length > 0 && (
              <tr>
                <td />
                <td>
                  {view.vehicle.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </td>
                <td />
                <td />
                <td />
                <td />
                <td />
              </tr>
            )}
            {view.lines.map((line, index) => (
              <tr key={index}>
                <td>{line.code}</td>
                <td className={line.label ? "" : "sheet-empty"}>{line.label || "Désignation"}</td>
                <td>{line.quantity}</td>
                <td>{line.net}</td>
                <td>{line.unit}</td>
                <td>{line.total}</td>
                <td>{line.vat}</td>
              </tr>
            ))}
            <tr aria-hidden className="sheet-fill">
              <td />
              <td />
              <td />
              <td />
              <td />
              <td />
              <td />
            </tr>
          </tbody>
        </table>

        {view.note && (
          <div className="sheet-note">
            <b>Important</b>
            <p>{view.note}</p>
          </div>
        )}
        <div className="sheet-legal">
          {view.legal.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>

        <div className="sheet-foot">
          {view.vat && (
            <dl className="sheet-meta sheet-vat">
              <div>
                <dt>Taux</dt>
                <dd>{view.vat.rate}</dd>
              </div>
              <div>
                <dt>Base HT</dt>
                <dd>{view.vat.net}</dd>
              </div>
              <div>
                <dt>Montant TVA</dt>
                <dd>{view.vat.amount}</dd>
              </div>
            </dl>
          )}
          <dl className="sheet-sums">
            {[...view.sums, view.due].map(({ label, value }) => (
              <div key={label} className={label === view.due.label ? "sheet-due" : undefined}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="sheet-registration">{view.registration}</p>
      </div>
    </div>
  );
}
