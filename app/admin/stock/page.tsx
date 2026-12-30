import { KeepFresh } from "@/components/admin/home/keep-fresh";
import { StockDesk } from "@/components/admin/home/stock-desk";
import { requireAdmin } from "@/lib/auth";

export default async function StockPage() {
  await requireAdmin();
  return (
    <>
      <KeepFresh />
      <StockDesk />
    </>
  );
}
