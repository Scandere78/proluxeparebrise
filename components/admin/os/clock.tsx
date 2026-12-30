"use client";

import { useSyncExternalStore } from "react";
import { clockOf } from "@/lib/admin/calendar";
import { toParisInput } from "@/lib/paris-time";

const day = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Paris" });

function everyFewSeconds(onChange: () => void) {
  const timer = setInterval(onChange, 5000);
  return () => clearInterval(timer);
}

export function Clock() {
  const now = useSyncExternalStore(everyFewSeconds, () => toParisInput(new Date()), () => null);
  return (
    <p className="os-clock">
      {now && (
        <>
          <span>{day.format(new Date())}</span> <b>{clockOf(now)}</b>
        </>
      )}
    </p>
  );
}
