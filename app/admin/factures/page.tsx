import Link from "next/link";
import { Empty, Filters, PageHead, Pager, SearchBox, StatusTabs } from "@/components/admin/list-parts";
import { GarageDot } from "@/components/admin/plate";
import { readGarage } from "@/lib/admin/garage";
import { INVOICE_TO_GIVE, paging, plateSearch, readListParams } from "@/lib/admin/list";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatEuros } from "@/lib/format";
import { literal } from "@/lib/like";
import type { Prisma } from "@/lib/generated/prisma/client";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const VIEWS = { attente: "À envoyer", avoirs: "Avoirs" };
const VIEW_FILTER: Record<string, Prisma.InvoiceWhereInput> = {
  attente: INVOICE_TO_GIVE,
  avoirs: { kind: "AVOIR" },
};
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });

export default async function InvoicesPage({ searchParams }: Props) {
  await requireAdmin();
  const params = readListParams(await searchParams);
  const contains = { contains: literal(params.q), mode: "insensitive" as const };
  const where: Prisma.InvoiceWhereInput = {
    site: await readGarage(),
    ...VIEW_FILTER[params.statut],
    OR: params.q ? [{ number: contains }, { buyerName: contains }, ...plateSearch(params.q)] : undefined,
  };
  const [invoices, total] = await Promise.all([
    db.invoice.findMany({
      where,
      orderBy: { issuedAt: "desc" },
      omit: { pdf: true },
      ...paging(params.page),
    }),
    db.invoice.count({ where }),
  ]);

  return (
    <>
      <PageHead title="Factures" action={{ href: "/admin/factures/nouvelle", label: "Facture" }} />
      <Filters>
        <StatusTabs base="/admin/factures" params={params} options={VIEWS} />
        <SearchBox base="/admin/factures" params={params} placeholder="Client, numéro ou plaque" />
      </Filters>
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
                  <span className={invoice.sentAt || invoice.handedAt || invoice.creditedById ? "text-dim" : "font-semibold"}>
                    {invoice.creditedById ? "Annulée" : invoice.sentAt ? "Envoyée" : invoice.handedAt ? "Remise" : "À envoyer"}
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
