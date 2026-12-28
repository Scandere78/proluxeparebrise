"use client";

import { useState } from "react";
import type { OpenDay } from "@/lib/slots";

const FIRST_DAYS = 7;
const format = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/** Le jour, puis l'heure. L'heure choisie part dans le champ « slot » du formulaire. */
export function SlotPicker({ days, error }: { days: OpenDay[]; error?: string }) {
  const [wanted, setWanted] = useState("");
  const [all, setAll] = useState(false);
  const open = days.find(({ day }) => day === wanted) ?? days[0];
  if (!open) return null;

  return (
    <div>
      <div role="group" aria-label="Jour" className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {(all ? days : days.slice(0, FIRST_DAYS)).map(({ day }) => (
          <button
            key={day}
            type="button"
            aria-pressed={day === open.day}
            aria-label={format(day, { weekday: "long", day: "numeric", month: "long" })}
            onClick={() => setWanted(day)}
            className="slot-day"
          >
            <span>{format(day, { weekday: "short" })}</span>
            <b>{format(day, { day: "numeric" })}</b>
            <span>{format(day, { month: "short" })}</span>
          </button>
        ))}
        {!all && days.length > FIRST_DAYS && (
          <button type="button" onClick={() => setAll(true)} className="link min-h-11 justify-self-start sm:col-span-7">
            Plus tard
          </button>
        )}
      </div>
      <fieldset className="mt-5" aria-invalid={Boolean(error)}>
        <legend className="mb-2 font-bold first-letter:uppercase">
          {format(open.day, { weekday: "long", day: "numeric", month: "long" })}
        </legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {open.times.map((time) => (
            <label key={`${open.day}T${time}`} className="slot-time">
              <input type="radio" name="slot" value={`${open.day}T${time}`} className="sr-only" />
              {time.replace(":", " h ").replace(" h 00", " h")}
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p className="mt-2 text-sm font-bold text-action">{error}</p>}
    </div>
  );
}
