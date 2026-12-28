import { deleteLoanCar, saveLoanCar } from "@/app/actions/admin-shop";
import { AdminForm, AdminInput, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { Plate } from "@/components/admin/plate";
import { QuickButton } from "@/components/admin/quick-button";
import { db } from "@/lib/db";
import type { Site } from "@/lib/generated/prisma/enums";

/** Le parc de voitures prêtées pendant les travaux. */
export async function LoanCars({ site }: { site: Site }) {
  const cars = await db.loanCar.findMany({ where: { site }, orderBy: { createdAt: "asc" } });
  return (
    <>
      {cars.length > 0 && (
        <ul className="mb-6 divide-y divide-line border-y border-line">
          {cars.map(({ id, name, plate }) => (
            <li key={id} className="flex min-h-16 items-center gap-4 py-2">
              <span className="flex-1 font-semibold">{name}</span>
              <Plate value={plate} />
              <QuickButton action={deleteLoanCar.bind(null, id)}>Retirer</QuickButton>
            </li>
          ))}
        </ul>
      )}
      <AdminForm key={cars.length} action={saveLoanCar} className="grid items-end gap-4 sm:grid-cols-[1fr_12rem_auto]">
        <input type="hidden" name="site" value={site} />
        <AdminInput label="Voiture" name="loanName" placeholder="Clio blanche" />
        <AdminInput label="Immatriculation" name="loanPlate" placeholder="AB-123-CD" />
        <SubmitButton>Ajouter</SubmitButton>
        <div className="sm:col-span-3">
          <FormStatus />
        </div>
      </AdminForm>
    </>
  );
}
