import Link from "next/link";
import { AppointmentPanel } from "@/components/admin/appointment/appointment-panel";
import { requireAdmin } from "@/lib/auth";

export default async function AppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  return (
    <div className="max-w-xl">
      <Link href="/admin/calendrier" className="link mb-4 inline-block py-2">
        Calendrier
      </Link>
      <AppointmentPanel id={(await params).id} />
    </div>
  );
}
