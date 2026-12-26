import { NewAppointment, type NewAppointmentParams } from "@/components/admin/appointment/new-appointment";
import { requireAdmin } from "@/lib/auth";

export default async function NewAppointmentPage({ searchParams }: { searchParams: Promise<NewAppointmentParams> }) {
  await requireAdmin();
  return (
    <div className="max-w-2xl">
      <NewAppointment {...await searchParams} />
    </div>
  );
}
