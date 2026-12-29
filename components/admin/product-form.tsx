import { saveProduct } from "@/app/actions/admin";
import {
  AdminForm,
  AdminInput,
  AdminSelect,
  AdminTextarea,
  FormStatus,
  SubmitButton,
} from "@/components/admin/admin-form";
import { CategoryField } from "@/components/admin/category-field";
import { SEASON_LABEL } from "@/lib/format";
import type { Product } from "@/lib/generated/prisma/client";

const euros = (cents?: number | null) => (cents ? (cents / 100).toFixed(2).replace(".", ",") : "");

const GradeSelect = ({ label, name, grades, value }: { label: string; name: string; grades: string; value?: string }) => (
  <AdminSelect label={label} name={name} defaultValue={value ?? ""}>
    <option value="">Aucune</option>
    {[...grades].map((grade) => (
      <option key={grade}>{grade}</option>
    ))}
  </AdminSelect>
);

export function ProductForm({ product, categories }: { product?: Product; categories: { id: string; name: string }[] }) {
  return (
    <AdminForm action={saveProduct} className="grid gap-5 sm:grid-cols-6">
      {product && (
        <>
          <input type="hidden" name="id" value={product.id} />
          <input type="hidden" name="stockSeen" value={product.stock} />
          <input type="hidden" name="barcodeSeen" value={product.barcode ?? ""} />
        </>
      )}
      <AdminInput label="Nom" name="name" defaultValue={product?.name} className="sm:col-span-4" />
      <AdminInput label="Marque" name="brand" defaultValue={product?.brand} className="sm:col-span-2" />
      <div className="sm:col-span-2">
        <CategoryField categories={categories} selected={product?.categoryId} />
      </div>
      <AdminInput label="Référence" name="reference" defaultValue={product?.reference ?? ""} className="sm:col-span-2" />
      <AdminSelect label="État" name="condition" defaultValue={product?.condition ?? "NEUF"} className="sm:col-span-2">
        <option value="NEUF">Neuf</option>
        <option value="OCCASION">Occasion</option>
      </AdminSelect>
      <AdminInput
        label="Prix en euros"
        name="priceCents"
        inputMode="decimal"
        placeholder="89,90"
        defaultValue={euros(product?.priceCents)}
        className="sm:col-span-2"
      />
      <AdminInput
        label="Ancien prix barré"
        name="beforeCents"
        inputMode="decimal"
        defaultValue={euros(product?.beforeCents)}
        hint="Facultatif. La loi demande le prix le plus bas des 30 derniers jours."
        className="sm:col-span-2"
      />
      <AdminInput
        // Si une réservation change le stock, le champ repart de la nouvelle valeur au lieu de l'écraser.
        key={product?.stock}
        label="Stock"
        name="stock"
        inputMode="numeric"
        defaultValue={product?.stock ?? 0}
        className="sm:col-span-2"
      />

      <AdminInput
        key={`code-${product?.barcode}`}
        label="Code-barres"
        name="barcode"
        inputMode="numeric"
        maxLength={40}
        defaultValue={product?.barcode ?? ""}
        hint="Facultatif. Les chiffres sous les barres de la boîte."
        className="sm:col-span-3"
      />

      <fieldset className="grid grid-cols-3 gap-4 border-t border-line pt-5 sm:col-span-6 sm:grid-cols-5">
        <legend className="float-left mb-1 font-bold">Pour un pneu ou une jante</legend>
        <AdminInput label="Largeur" name="width" inputMode="numeric" placeholder="205" defaultValue={product?.width ?? ""} />
        <AdminInput label="Hauteur" name="height" inputMode="numeric" placeholder="55" defaultValue={product?.height ?? ""} />
        <AdminInput
          label="Diamètre"
          name="diameter"
          inputMode="numeric"
          placeholder="16"
          defaultValue={product?.diameter ?? ""}
        />
        <AdminInput label="Indices" name="loadSpeed" placeholder="91V" defaultValue={product?.loadSpeed} />
        <AdminSelect label="Saison" name="season" defaultValue={product?.season ?? ""} className="col-span-2 sm:col-span-1">
          <option value="">Aucune</option>
          {Object.entries(SEASON_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </AdminSelect>
      </fieldset>

      <fieldset className="grid grid-cols-2 gap-4 border-t border-line pt-5 sm:col-span-6 sm:grid-cols-5">
        <legend className="float-left mb-1 font-bold">Étiquette européenne du pneu</legend>
        <p className="col-span-full -mt-2 text-sm text-dim">Obligatoire près du prix pour un pneu neuf. Tout est écrit sur l&apos;étiquette collée au pneu.</p>
        <GradeSelect label="Consommation" name="labelFuel" grades="ABCDE" value={product?.labelFuel} />
        <GradeSelect label="Sol mouillé" name="labelWet" grades="ABCDE" value={product?.labelWet} />
        <AdminInput label="Bruit, en dB" name="labelNoiseDb" inputMode="numeric" placeholder="71" defaultValue={product?.labelNoiseDb ?? ""} />
        <GradeSelect label="Classe de bruit" name="labelNoise" grades="ABC" value={product?.labelNoise} />
        <AdminInput label="Numéro EPREL" name="eprelId" inputMode="numeric" defaultValue={product?.eprelId} />
        <label className="col-span-full flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" name="labelSnow" defaultChecked={product?.labelSnow} className="size-5" />
          Pneu neige, symbole montagne et flocon (3PMSF)
        </label>
      </fieldset>

      <AdminTextarea
        label="Description"
        name="description"
        rows={5}
        maxLength={3000}
        defaultValue={product?.description}
        className="sm:col-span-6"
      />
      <div className="flex flex-wrap items-center gap-4 sm:col-span-6">
        {product?.published ? (
          <>
            <SubmitButton name="published" value="oui">
              Enregistrer
            </SubmitButton>
            <SubmitButton name="published" value="non" className="btn btn-line">
              Retirer de la boutique
            </SubmitButton>
          </>
        ) : (
          <>
            <SubmitButton name="published" value="oui">
              Mettre en boutique
            </SubmitButton>
            <SubmitButton name="published" value="non" className="btn btn-line">
              Garder de côté
            </SubmitButton>
          </>
        )}
        <FormStatus />
      </div>
    </AdminForm>
  );
}
