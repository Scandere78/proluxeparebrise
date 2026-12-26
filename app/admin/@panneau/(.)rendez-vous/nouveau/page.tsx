import { NewAppointment, type NewAppointmentParams } from "@/components/admin/appointment/new-appointment";
import { Drawer } from "@/components/admin/shell/drawer";
import { requireAdmin } from "@/lib/auth";

export default async function NewAppointmentDrawer({ searchParams }: { searchParams: Promise<NewAppointmentParams> }) {
  await requireAdmin();
  return (
    <Drawer label="Nouveau rendez-vous">
      <NewAppointment {...await searchParams} />
    </Drawer>
  );
}
