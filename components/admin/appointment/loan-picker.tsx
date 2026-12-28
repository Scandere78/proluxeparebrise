"use client";

import { useTransition } from "react";
import { lendCar } from "@/app/actions/admin-shop";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";

type Props = { id: string; cars: { id: string; name: string; plate: string }[]; lent: string | null; wanted: boolean };

/** La voiture de prêt de ce client. Le serveur refuse celle déjà promise ce jour-là. */
export function LoanPicker({ id, cars, lent, wanted }: Props) {
  const [pending, start] = useTransition();
  const announce = useAnnounce();
  return (
    <label className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
      <span className={wanted && !lent ? "font-bold" : ""}>{wanted && !lent ? "Demande une voiture de prêt" : "Voiture de prêt"}</span>
      <select
        value={lent ?? ""}
        disabled={pending}
        onChange={(event) => {
          const car = event.target.value || null;
          start(async () => {
            const result = await attempt(() => lendCar(id, car));
            if (result) announce(result);
          });
        }}
        className="field w-auto max-w-full"
      >
        <option value="">Aucune</option>
        {cars.map(({ id: key, name, plate }) => (
          <option key={key} value={key}>
            {[name, plate].filter(Boolean).join(", ")}
          </option>
        ))}
      </select>
    </label>
  );
}
