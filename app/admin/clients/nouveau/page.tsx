import Link from "next/link";
import { CustomerForm } from "@/components/admin/customer-form";
import { requireAdmin } from "@/lib/auth";

export default async function NewCustomerPage() {
  await requireAdmin();
  return (
    <>
      <Link href="/admin/clients" className="link inline-block py-2">
        Clients
      </Link>
      <h1 className="title title-lg mb-8 mt-2">Nouveau client</h1>
      <CustomerForm />
    </>
  );
}
