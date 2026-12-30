import Link from "next/link";
import { Empty, Filters, PageHead, Pager, SearchBox, StatusTabs } from "@/components/admin/list-parts";
import { GarageLogo } from "@/components/admin/plate";
import { readGarage } from "@/lib/admin/garage";
import { INVOICE_TO_COLLECT, INVOICE_TO_GIVE, paging, plateSearch, readListParams } from "@/lib/admin/list";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatEuros } from "@/lib/format";
import { literal } from "@/lib/like";
import type { Prisma } from "@/lib/generated/prisma/client";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const VIEWS = { encaisser: "À encaisser", attente: "À envoyer", avoirs: "Avoirs" };
const VIEW_FILTER: Record<string, Prisma.InvoiceWhereInput> = {
  encaisser: INVOICE_TO_COLLECT,
  attente: INVOICE_TO_GIVE,
  avoirs: { kind: "AVOIR" },
};
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });

export default async function InvoicesPage({ searchParams }: Props) {
  await requireAdmin();
  const params = readListParams(await searchParams);
  const contains = { contains: literal(params.q), mode: "insensitive" as const };
  const garage = await readGarage();
  const where: Prisma.InvoiceWhereInput = {
    site: garage,
    ...VIEW_FILTER[params.statut],
    OR: params.q ? [{ number: contains }, { buyerName: contains }, ...plateSearch(params.q)] : undefined,
  };
  const [invoices, total, owed] = await Promise.all([
    db.invoice.findMany({
      where,
      orderBy: { issuedAt: "desc" },
      omit: { pdf: true },
      ...paging(params.page),
    }),
    db.invoice.count({ where }),
    db.invoice.aggregate({ where: { ...INVOICE_TO_COLLECT, site: garage }, _sum: { totalCents: true, depositCents: true }, _count: true }),
  ]);

  return (
    <>
      <PageHead title="Factures" action={{ href: "/admin/factures/nouvelle", label: "Facture" }} />
      <Filters>
        <StatusTabs base="/admin/factures" params={params} options={VIEWS} />
        <SearchBox base="/admin/factures" params={params} placeholder="Client, numéro ou plaque" />
      </Filters>
      {owed._count > 0 && params.statut !== "avoirs" && (
        <p className="border-b border-line py-3">
          <b className="tabular-nums">{formatEuros((owed._sum.totalCents ?? 0) - (owed._sum.depositCents ?? 0))}</b> à encaisser sur {owed._count}{" "}
          {owed._count > 1 ? "factures" : "facture"}
        </p>
      )}
      {invoices.length ? (
        <table className="grid-table">
          <thead>
            <tr>
              {!garage && (
                <th scope="col" className="w-10">
                  <span className="sr-only">Site</span>
                </th>
              )}
              <th scope="col" className="max-sm:hidden">Numéro</th>
              <th scope="col" className="max-md:hidden">Date</th>
              <th scope="col">Client</th>
              <th scope="col" className="max-xl:hidden">Voiture</th>
              <th scope="col" className="max-lg:hidden">Envoi</th>
              <th scope="col" className="max-md:hidden">Règlement</th>
              <th scope="col" className="is-number">Total TTC</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => {
              const sent = invoice.sentAt ? "Envoyée" : invoice.handedAt ? "Remise" : <b>À envoyer</b>;
              const paid = invoice.creditedById ? "Annulée" : invoice.kind === "AVOIR" ? "Avoir" : invoice.paidAt ? "Encaissée" : <b>À encaisser</b>;
              return (
                <tr key={invoice.id}>
                  {!garage && (
                    <td>
                      <GarageLogo site={invoice.site} />
                    </td>
                  )}
                  <td className="whitespace-nowrap tabular-nums max-sm:hidden">{invoice.number}</td>
                  <td className="whitespace-nowrap tabular-nums max-md:hidden">{date.format(invoice.issuedAt)}</td>
                  <td className="w-full">
                    <Link href={`/admin/factures/${invoice.id}`} className="row-link">
                      {invoice.buyerName}
                    </Link>
                    <span className="block text-dim sm:hidden">{invoice.number}</span>
                    <span className="block md:hidden">{paid}</span>
                  </td>
                  <td className="whitespace-nowrap max-xl:hidden">{[invoice.vehicle, invoice.plate].filter(Boolean).join(", ")}</td>
                  <td className="whitespace-nowrap max-lg:hidden">{invoice.creditedById ? "" : sent}</td>
                  <td className="whitespace-nowrap max-md:hidden">{paid}</td>
                  <td className="is-number whitespace-nowrap font-bold">{formatEuros(invoice.totalCents)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <Empty>Aucune facture ici.</Empty>
      )}
      <Pager base="/admin/factures" params={params} total={total} />
    </>
  );
}
