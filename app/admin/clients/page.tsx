import Link from "next/link";
import { Empty, Filters, PageHead, Pager, SearchBox } from "@/components/admin/list-parts";
import { readGarage } from "@/lib/admin/garage";
import { customerSearch, customersOf, paging, readListParams } from "@/lib/admin/list";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatPhone } from "@/lib/validation";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function CustomersPage({ searchParams }: Props) {
  await requireAdmin();
  const params = readListParams(await searchParams);
  const garage = await readGarage();
  const where = { AND: [customerSearch(params.q) ?? {}, garage ? customersOf(garage) : {}] };
  const [customers, total] = await Promise.all([
    db.customer.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        appointments: {
          where: { OR: [{ vehicle: { not: "" } }, { plate: { not: "" } }] },
          orderBy: { createdAt: "desc" },
          select: { vehicle: true, plate: true },
          take: 1,
        },
      },
      ...paging(params.page),
    }),
    db.customer.count({ where }),
  ]);

  return (
    <>
      <PageHead title="Clients" action={{ href: "/admin/clients/nouveau", label: "Client" }}>
        <a href="/admin/export/clients" download className="btn btn-line max-sm:hidden">
          Exporter pour Excel
        </a>
      </PageHead>
      <Filters>
        <SearchBox base="/admin/clients" params={params} placeholder="Nom, société, téléphone" />
        <p className="tabular-nums text-dim">{total > 1 ? `${total} clients` : `${total} client`}</p>
      </Filters>
      {customers.length ? (
        <ul className="divide-y divide-line">
          {customers.map((customer) => {
            const car = customer.appointments[0];
            return (
              <li key={customer.id}>
                <Link href={`/admin/clients/${customer.id}`} className="row">
                  <span className="min-w-0 flex-1">
                    <span className="row-title">{customer.name}</span>
                    <span className="row-detail">
                      {car ? [car.vehicle, car.plate].filter(Boolean).join(", ") : customer.company || customer.email}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">{formatPhone(customer.phone)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>Aucun client ici.</Empty>
      )}
      <Pager base="/admin/clients" params={params} total={total} />
    </>
  );
}
