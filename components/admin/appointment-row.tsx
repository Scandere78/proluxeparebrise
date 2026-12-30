import Link from "next/link";
import { StatusText } from "@/components/admin/list-parts";
import { GarageLogo } from "@/components/admin/plate";
import { APPOINTMENT_STATUS } from "@/lib/admin/labels";
import { formatDateTime, formatDay } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";

type Appointment = Prisma.AppointmentGetPayload<{ include: { customer: { select: { name: true } } } }>;

export function AppointmentRow({ appointment: a }: { appointment: Appointment }) {
  return (
    <li>
      <Link scroll={false} href={`/admin/rendez-vous/${a.id}`} className="row">
        <GarageLogo site={a.site} />
        <span className="min-w-0 flex-1">
          <span className="row-title">{[a.vehicle, a.plate].filter(Boolean).join(", ") || a.customer.name}</span>
          <span className="row-detail">{[a.vehicle || a.plate ? a.customer.name : "", a.service].filter(Boolean).join(", ")}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block tabular-nums">
            {a.scheduledAt ? formatDateTime(a.scheduledAt) : a.preferredDate ? `Voudrait le ${formatDay(a.preferredDate)}` : ""}
          </span>
          <StatusText status={a.status} label={APPOINTMENT_STATUS[a.status]} />
        </span>
      </Link>
    </li>
  );
}
