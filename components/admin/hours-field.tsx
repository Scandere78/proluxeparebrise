"use client";

import { useState } from "react";
import { useError } from "@/components/admin/admin-form";
import { DAYS } from "@/lib/format";
import type { SettingsData } from "@/lib/validation";

function DayError({ index }: { index: number }) {
  const day = useError(`hours.${index}`);
  const open = useError(`hours.${index}.open`);
  const close = useError(`hours.${index}.close`);
  const error = day ?? open ?? close;
  return error ? <p className="basis-full text-sm font-bold text-action">{error}</p> : null;
}

export function HoursField({ hours }: { hours: SettingsData["hours"] }) {
  const [open, setOpen] = useState(hours.map(Boolean));
  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-1.5 font-bold">Horaires</legend>
      <div className="divide-y divide-line border-y border-line">
        {DAYS.map((day, index) => (
          <div key={day} className="flex min-h-16 flex-wrap items-center gap-x-5 gap-y-2 py-2">
            <label className="flex min-h-11 w-32 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                name={`open-${index}`}
                checked={open[index]}
                onChange={(event) => setOpen(open.map((value, i) => (i === index ? event.target.checked : value)))}
                className="size-5"
              />
              {day}
            </label>
            {open[index] ? (
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  name={`from-${index}`}
                  aria-label={`${day}, ouverture`}
                  defaultValue={hours[index]?.open ?? "10:00"}
                  className="field w-auto"
                />
                à
                <input
                  type="time"
                  name={`to-${index}`}
                  aria-label={`${day}, fermeture`}
                  defaultValue={hours[index]?.close ?? "19:00"}
                  className="field w-auto"
                />
              </div>
            ) : (
              <span className="text-dim">Fermé</span>
            )}
            <DayError index={index} />
          </div>
        ))}
      </div>
    </fieldset>
  );
}
