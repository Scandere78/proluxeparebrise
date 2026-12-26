import { AppointmentRow } from "@/components/admin/appointment-row";
import { Empty, Filters, PageHead, Pager, SearchBox, StatusTabs } from "@/components/admin/list-parts";
import { readGarage } from "@/lib/admin/garage";
import { APPOINTMENT_STATUS } from "@/lib/admin/labels";
import { customerSearch, paging, plateSearch, readListParams } from "@/lib/admin/list";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import type { AppointmentStatus } from "@/lib/generated/prisma/enums";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function AppointmentsPage({ searchParams }: Props) {
  await requireAdmin();
  const params = readListParams(await searchParams);
  const status = Object.hasOwn(APPOINTMENT_STATUS, params.statut) ? (params.statut as AppointmentStatus) : undefined;
  const site = await readGarage();
  const search = customerSearch(params.q);
  const where = {
    status,
    site,
    OR: search ? [{ customer: search }, ...plateSearch(params.q)] : undefined,
  };
  const [appointments, total, groups] = await Promise.all([
    db.appointment.findMany({
      where,
      // Les confirmés se lisent comme un agenda, le reste du plus récent au plus ancien.
      orderBy: status === "CONFIRME" ? { scheduledAt: "asc" } : { createdAt: "desc" },
      include: { customer: { select: { name: true } } },
      ...paging(params.page),
    }),
    db.appointment.count({ where }),
    db.appointment.groupBy({ by: ["status"], where: { site }, _count: true }),
  ]);

  return (
    <>
      <PageHead title="Rendez-vous" action={{ href: "/admin/rendez-vous/nouveau", label: "Rendez-vous" }} />
      <Filters>
        <StatusTabs
          base="/admin/rendez-vous"
          params={params}
          options={APPOINTMENT_STATUS}
          counts={Object.fromEntries(groups.map((g) => [g.status, g._count]))}
        />
        <SearchBox base="/admin/rendez-vous" params={params} placeholder="Nom, téléphone ou plaque" />
      </Filters>
      {appointments.length ? (
        <ul className="divide-y divide-line">
          {appointments.map((appointment) => (
            <AppointmentRow key={appointment.id} appointment={appointment} />
          ))}
        </ul>
      ) : (
        <Empty>Aucun rendez-vous ici.</Empty>
      )}
      <Pager base="/admin/rendez-vous" params={params} total={total} />
    </>
  );
}
