"use client";

import { useState, useTransition } from "react";
import { setPrice } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";
import { parseEuros } from "@/lib/validation";

const typed = (cents: number) => (cents ? (cents / 100).toFixed(2).replace(".", ",") : "");

/** Le prix se corrige dans la liste. Il part avec Entrée, ou en quittant la case. */
export function PriceInput({ id, cents, name }: { id: string; cents: number; name: string }) {
  const [value, setValue] = useState(typed(cents));
  const [isWrong, setIsWrong] = useState(false);
  const [pending, startTransition] = useTransition();
  const announce = useAnnounce();

  function save() {
    if (pending || value.trim() === typed(cents)) return;
    startTransition(async () => {
      const result = await attempt(() => setPrice(id, cents, parseEuros(value) ?? 0));
      setIsWrong(!result.ok);
      announce(result);
    });
  }

  return (
    <input
      inputMode="decimal"
      aria-label={`Prix, ${name}`}
      aria-invalid={isWrong}
      placeholder="Prix"
      value={value}
      disabled={pending}
      onChange={(event) => setValue(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => event.key === "Enter" && save()}
      className="field cell-field w-24 text-right"
    />
  );
}
