"use client";

import { useState, useTransition } from "react";
import { setStock } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";

/** Corrige le stock depuis la liste, sans ouvrir la fiche. */
export function StockInput({ id, stock, name }: { id: string; stock: number; name: string }) {
  const [value, setValue] = useState(String(stock));
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const changed = value !== String(stock);

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await attempt(() => setStock(id, stock, value.trim() === "" ? Number.NaN : Number(value)));
          setError(result.ok ? "" : result.message);
        });
      }}
    >
      <input
        inputMode="numeric"
        aria-label={`Stock, ${name}`}
        aria-invalid={Boolean(error)}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="field w-16 px-2 text-center font-bold tabular-nums"
      />
      {changed && (
        <button type="submit" disabled={pending} className="min-h-12 px-1 font-bold underline">
          {pending ? "…" : "OK"}
        </button>
      )}
      {error && (
        <span role="alert" className="text-sm font-bold text-action">
          {error}
        </span>
      )}
    </form>
  );
}
