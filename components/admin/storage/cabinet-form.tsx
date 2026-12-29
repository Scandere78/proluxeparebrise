import { addCabinet } from "@/app/actions/admin-storage";
import { AdminForm, AdminInput, FormStatus, SubmitButton } from "@/components/admin/admin-form";

export function CabinetForm() {
  return (
    <AdminForm action={addCabinet} className="flex flex-wrap items-start gap-4">
      <AdminInput label="Nom de l'armoire" name="cabinet" maxLength={12} placeholder="A" autoCapitalize="characters" autoComplete="off" className="w-44" />
      <AdminInput label="Nombre d'étagères" name="shelves" inputMode="numeric" placeholder="6" className="w-44" />
      <div className="flex flex-wrap items-center gap-4 sm:mt-[1.875rem]">
        <SubmitButton>Ajouter</SubmitButton>
        <FormStatus />
      </div>
    </AdminForm>
  );
}
