"use client";

import { useState, useTransition } from "react";
import { setStock } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";

/** Le stock se corrige dans la liste. Il part avec Entrée, ou en quittant la case. */
export function StockInput({ id, stock, name }: { id: string; stock: number; name: string }) {
  const [value, setValue] = useState(String(stock));
  const [isWrong, setIsWrong] = useState(false);
  const [pending, startTransition] = useTransition();
  const announce = useAnnounce();

  function save() {
    if (pending || value.trim() === String(stock)) return;
    startTransition(async () => {
      const result = await attempt(() => setStock(id, stock, value.trim() === "" ? Number.NaN : Number(value)));
      setIsWrong(!result.ok);
      announce(result);
    });
  }

  return (
    <input
      inputMode="numeric"
      aria-label={`Stock, ${name}`}
      aria-invalid={isWrong}
      value={value}
      disabled={pending}
      onChange={(event) => setValue(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => event.key === "Enter" && save()}
      className="field cell-field w-16 text-right"
    />
  );
}
