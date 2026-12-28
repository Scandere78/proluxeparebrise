import Link from "next/link";
import { Empty, Filters, PageHead, Pager, SearchBox, StatusTabs } from "@/components/admin/list-parts";
import { GarageDot } from "@/components/admin/plate";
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
        <p className="mb-4 text-lg">
          <b className="tabular-nums">{formatEuros((owed._sum.totalCents ?? 0) - (owed._sum.depositCents ?? 0))}</b> à encaisser sur {owed._count}{" "}
          {owed._count > 1 ? "factures" : "facture"}
        </p>
      )}
      {invoices.length ? (
        <ul className="divide-y divide-line">
          {invoices.map((invoice) => (
            <li key={invoice.id}>
              <Link href={`/admin/factures/${invoice.id}`} className="row">
                <GarageDot site={invoice.site} />
                <span className="min-w-0 flex-1">
                  <span className="row-title">{invoice.buyerName}</span>
                  <span className="row-detail tabular-nums">
                    {invoice.number}, {date.format(invoice.issuedAt)}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-bold tabular-nums">{formatEuros(invoice.totalCents)}</span>
                  <span className="text-dim">
                    {invoice.creditedById ? (
                      "Annulée"
                    ) : (
                      <>
                        {invoice.sentAt ? "Envoyée" : invoice.handedAt ? "Remise" : <b className="font-semibold text-ink">À envoyer</b>}
                        {invoice.kind === "FACTURE" && (invoice.paidAt ? ", encaissée" : <b className="font-semibold text-ink">, à encaisser</b>)}
                      </>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Aucune facture ici.</Empty>
      )}
      <Pager base="/admin/factures" params={params} total={total} />
    </>
  );
}
