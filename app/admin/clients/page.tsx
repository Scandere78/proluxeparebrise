import Link from "next/link";
import { Empty, Filters, PageHead, Pager, SearchBox } from "@/components/admin/list-parts";
import { readGarage } from "@/lib/admin/garage";
import { customerSearch, customersOf, paging, readListParams } from "@/lib/admin/list";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { telHref } from "@/lib/format";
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
        <table className="grid-table">
          <thead>
            <tr>
              <th scope="col">Nom</th>
              <th scope="col" className="max-lg:hidden">Société</th>
              <th scope="col" className="max-sm:hidden">Voiture</th>
              <th scope="col" className="max-sm:hidden">Plaque</th>
              <th scope="col">Téléphone</th>
              <th scope="col" className="max-xl:hidden">E-mail</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((customer) => {
              const car = customer.appointments[0];
              return (
                <tr key={customer.id}>
                  <td className="min-w-40">
                    <Link href={`/admin/clients/${customer.id}`} className="row-link">
                      {customer.name}
                    </Link>
                    {car && <span className="block text-dim sm:hidden">{[car.vehicle, car.plate].filter(Boolean).join(", ")}</span>}
                  </td>
                  <td className="max-lg:hidden">{customer.company}</td>
                  <td className="max-sm:hidden">{car?.vehicle}</td>
                  <td className="whitespace-nowrap tabular-nums max-sm:hidden">{car?.plate}</td>
                  <td className="whitespace-nowrap tabular-nums">
                    <a href={telHref(customer.phone)} className="cell-link">
                      {formatPhone(customer.phone)}
                    </a>
                  </td>
                  <td className="max-xl:hidden">{customer.email}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <Empty>Aucun client ici.</Empty>
      )}
      <Pager base="/admin/clients" params={params} total={total} />
    </>
  );
}
