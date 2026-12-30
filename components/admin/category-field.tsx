"use client";

import { useState, useTransition } from "react";
import { createCategory } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";
import { AdminSelect } from "@/components/admin/admin-form";
import type { Site } from "@/lib/generated/prisma/enums";
import { slugify } from "@/lib/format";
import { SITES, shopOf, type Shop } from "@/lib/sites";

export type Category = { id: string; name: string; site: Site };
const SHOPS: Shop[] = ["CENTRALE", "PIECES"];

export function CategoryField({ categories, selected }: { categories: Category[]; selected?: string }) {
  const [list, setList] = useState(categories);
  const [value, setValue] = useState(selected ?? "");
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const [chosen, setShop] = useState<Shop | null>(null);
  // « Pneus hiver » part chez les pneus sans qu'on ait à y penser.
  const shop = chosen ?? shopOf(slugify(name ?? ""));

  function add() {
    if (!name || pending) return;
    startTransition(async () => {
      const result = await attempt(() => createCategory(name, shop));
      if (!("id" in result) || !result.id) return setError(result.message);
      const id = result.id;
      setList((current) => (current.some((c) => c.id === id) ? current : [...current, { id, name: name.trim(), site: shop }]));
      setValue(id);
      setName(null);
      setError("");
    });
  }

  return (
    <div>
      <AdminSelect label="Rayon" name="categoryId" value={value} onChange={(event) => setValue(event.target.value)}>
        <option value="">Choisir</option>
        {SHOPS.map((site) => (
          <optgroup key={site} label={SITES[site].name}>
            {list
              .filter((category) => category.site === site)
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </optgroup>
        ))}
      </AdminSelect>
      {name === null ? (
        <button type="button" onClick={() => setName("")} className="mt-1 min-h-11 text-sm font-bold underline">
          Créer un rayon
        </button>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            autoFocus
            aria-label="Nom du nouveau rayon"
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              add();
            }}
            className="field min-w-40 flex-1"
          />
          <select aria-label="Site du rayon" value={shop} onChange={(event) => setShop(event.target.value as Shop)} className="field w-auto">
            {SHOPS.map((site) => (
              <option key={site} value={site}>
                {SITES[site].name}
              </option>
            ))}
          </select>
          <button type="button" onClick={add} disabled={pending} className="btn btn-line">
            Créer
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-1 text-sm font-bold text-action">
          {error}
        </p>
      )}
    </div>
  );
}
