"use client";

import { useState, useTransition } from "react";
import { createCategory } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";
import { AdminSelect } from "@/components/admin/admin-form";

type Category = { id: string; name: string };

export function CategoryField({ categories, selected }: { categories: Category[]; selected?: string }) {
  const [list, setList] = useState(categories);
  const [value, setValue] = useState(selected ?? "");
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function add() {
    if (!name || pending) return;
    startTransition(async () => {
      const result = await attempt(() => createCategory(name));
      if (!("id" in result) || !result.id) return setError(result.message);
      const id = result.id;
      setList((current) => (current.some((c) => c.id === id) ? current : [...current, { id, name: name.trim() }]));
      setValue(id);
      setName(null);
      setError("");
    });
  }

  return (
    <div>
      <AdminSelect label="Rayon" name="categoryId" value={value} onChange={(event) => setValue(event.target.value)}>
        <option value="">Choisir</option>
        {list.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </AdminSelect>
      {name === null ? (
        <button type="button" onClick={() => setName("")} className="mt-1 min-h-11 text-sm font-bold underline">
          Créer un rayon
        </button>
      ) : (
        <div className="mt-2 flex gap-2">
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
            className="field"
          />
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
