import { Empty, Filters, PageHead, Pager, SearchBox, StatusTabs } from "@/components/admin/list-parts";
import { ORDER_INCLUDE, OrderRow } from "@/components/admin/order-row";
import { ORDER_STATUS } from "@/lib/admin/labels";
import { customerSearch, ORDER_TO_REFUND, paging, readListParams } from "@/lib/admin/list";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import type { OrderStatus } from "@/lib/generated/prisma/enums";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function OrdersPage({ searchParams }: Props) {
  await requireAdmin();
  const params = readListParams(await searchParams);
  const status = Object.hasOwn(ORDER_STATUS, params.statut) ? (params.statut as OrderStatus) : undefined;
  const number = /^\d{1,7}$/.test(params.q) ? Number(params.q) : undefined;
  const search = customerSearch(params.q);
  const where = params.numero
    ? { number: params.numero }
    : { ...(params.statut === "rembourser" ? ORDER_TO_REFUND : { status }), AND: search ? { OR: [{ customer: search }, ...(number ? [{ number }] : [])] } : undefined };
  const [orders, total, groups, toRefund] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: ORDER_INCLUDE,
      ...paging(params.page),
    }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["status"], _count: true }),
    db.order.count({ where: ORDER_TO_REFUND }),
  ]);

  return (
    <>
      <PageHead title="Commandes" />
      <Filters>
        <StatusTabs
          base="/admin/commandes"
          params={params}
          options={{ ...(toRefund > 0 && { rembourser: "À rembourser" }), ...ORDER_STATUS }}
          counts={{ rembourser: toRefund, ...Object.fromEntries(groups.map((g) => [g.status, g._count])) }}
        />
        <SearchBox base="/admin/commandes" params={params} placeholder="Nom, téléphone ou numéro" />
      </Filters>
      {orders.length ? (
        <ul className="divide-y divide-line">
          {orders.map((order) => (
            <OrderRow key={order.id} order={order} open={orders.length === 1} />
          ))}
        </ul>
      ) : (
        <Empty>Aucune commande ici.</Empty>
      )}
      <Pager base="/admin/commandes" params={params} total={total} />
    </>
  );
}
