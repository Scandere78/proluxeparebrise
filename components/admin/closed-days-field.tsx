"use client";

import { useState } from "react";
import { formatDay } from "@/lib/format";

/** Congés et fermetures : ces jours-là, aucun créneau en ligne. */
export function ClosedDaysField({ days }: { days: string[] }) {
  const [closed, setClosed] = useState(days);
  const [next, setNext] = useState("");
  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-1.5 font-bold">Jours de fermeture</legend>
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" aria-label="Jour à fermer" value={next} onChange={(event) => setNext(event.target.value)} className="field w-auto" />
        <button
          type="button"
          disabled={!next}
          className="btn btn-line"
          onClick={() => {
            setClosed([...new Set([...closed, next])].sort());
            setNext("");
          }}
        >
          Fermer ce jour
        </button>
      </div>
      {closed.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {closed.map((day) => (
            <li key={day}>
              <input type="hidden" name="closedDay" value={day} />
              <button type="button" onClick={() => setClosed(closed.filter((value) => value !== day))} className="act" aria-label={`Rouvrir le ${formatDay(new Date(day))}`}>
                {formatDay(new Date(day))} <span aria-hidden>×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-sm text-dim">Pris en compte avec « Mettre le site à jour ».</p>
    </fieldset>
  );
}
