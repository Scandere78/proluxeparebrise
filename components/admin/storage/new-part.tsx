"use client";

import { Camera } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import type { AdminResult } from "@/app/actions/admin";
import { AdminForm, AdminInput, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { CategoryField, type Category } from "@/components/admin/category-field";
import { askPart } from "@/components/admin/storage/ask-part";
import { WebPrices } from "@/components/admin/storage/web-prices";
import type { PartHint } from "@/lib/find-part";
import type { Part } from "@/lib/storage";

type Props = {
  barcode: string | null;
  reference: string;
  /** Ce que la recherche par code-barres a trouvé, parfois après l'ouverture du formulaire. */
  hint: PartHint | null;
  canRead: boolean;
  categories: Category[];
  onAdd: (form: FormData, photo: File | null) => Promise<AdminResult>;
  onKnown: (part: Part) => void;
  onCancel: () => void;
};

const typed = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/** Une pièce sortie du carton. L'IA propose, rien ne s'enregistre sans un appui. */
export function NewPart({ barcode, reference, hint, canRead, categories, onAdd, onKnown, onCancel }: Props) {
  const [used, setUsed] = useState(hint);
  const [fields, setFields] = useState({ name: hint?.name ?? "", reference: hint?.reference || reference, brand: hint?.brand ?? "" });
  const [known, setKnown] = useState<Part | null>(null);
  const [price, setPrice] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);

  /** Remplit les champs vides et ceux de la lecture d'avant. Ce qui est tapé à la main reste. */
  function fillFrom(next: PartHint) {
    setFields((now) => {
      const pick = (field: keyof typeof now) => (!now[field] || now[field] === used?.[field] || now[field] === reference ? next[field] || now[field] : now[field]);
      return { name: pick("name"), reference: pick("reference"), brand: pick("brand") };
    });
    setUsed(next);
  }
  const bind = (field: keyof typeof fields) => ({ name: field, value: fields[field], onChange: (event: ChangeEvent<HTMLInputElement>) => setFields((now) => ({ ...now, [field]: event.target.value })) });

  async function read(file: File) {
    setPhoto(file);
    setReading(true);
    setMessage("");
    const answer = await askPart({ photo: file });
    setReading(false);
    if ("message" in answer) return setMessage(answer.message);
    fillFrom(answer.hint);
    setKnown(answer.known);
  }

  return (
    <AdminForm action={(form) => onAdd(form, photo)} className="grid grid-cols-2 gap-4">
      <div className="col-span-2">
        {barcode && <p className="text-dim">Code-barres {barcode}</p>}
        {canRead && (
          <>
            <button type="button" disabled={reading} onClick={() => input.current?.click()} className="btn btn-line mt-2 w-full">
              <Camera aria-hidden className="size-5" />
              {reading ? "Lecture de l'étiquette" : photo ? "Reprendre l'étiquette en photo" : "Lire l'étiquette en photo"}
            </button>
            <input
              ref={input}
              type="file"
              accept="image/*"
              capture="environment"
              tabIndex={-1}
              aria-hidden
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void read(file);
              }}
            />
          </>
        )}
        <p role="status" className="font-bold">
          {message}
        </p>
        {hint && !used && (
          <button type="button" onClick={() => fillFrom(hint)} className="min-h-11 text-left font-bold underline">
            Trouvé : {[hint.name, hint.brand, hint.reference].filter(Boolean).join(" ")}. Remplir
          </button>
        )}
        {known && (
          <button type="button" onClick={() => onKnown(known)} className="min-h-11 text-left font-bold underline">
            {known.reference} est déjà dans vos produits. L&apos;ouvrir
          </button>
        )}
      </div>
      <input type="hidden" name="barcode" value={barcode ?? ""} />
      <AdminInput label="Nom" {...bind("name")} autoFocus={!hint} maxLength={120} placeholder="Filtre à huile" className="col-span-2" />
      <AdminInput label="Référence" {...bind("reference")} maxLength={60} />
      <AdminInput label="Marque" {...bind("brand")} maxLength={60} />
      <CategoryField categories={categories} />
      <AdminInput label="Quantité" name="stock" inputMode="numeric" defaultValue={1} />
      <div className="col-span-2">
        <AdminInput label="Votre prix (facultatif)" name="priceCents" inputMode="decimal" placeholder="89,90" value={price} onChange={(event) => setPrice(event.target.value)} />
        {used && (
          <div className="mt-3">
            <p className="font-bold">Vu sur internet</p>
            <WebPrices prices={used.prices} onUse={(cents) => setPrice(typed(cents))} />
          </div>
        )}
      </div>
      <div className="col-span-2 flex flex-wrap items-center gap-4">
        <SubmitButton>Ajouter, puis ranger</SubmitButton>
        <button type="button" onClick={onCancel} className="min-h-12 font-bold underline">
          Annuler
        </button>
        <FormStatus />
      </div>
    </AdminForm>
  );
}
