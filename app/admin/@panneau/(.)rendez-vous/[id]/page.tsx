import { AppointmentPanel } from "@/components/admin/appointment/appointment-panel";
import { Drawer } from "@/components/admin/shell/drawer";
import { requireAdmin } from "@/lib/auth";

export default async function AppointmentDrawer({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  return (
    <Drawer key={id} label="Fiche voiture">
      <AppointmentPanel id={id} />
    </Drawer>
  );
}
