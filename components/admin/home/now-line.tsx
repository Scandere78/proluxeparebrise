"use client";

import { useEffect, useState } from "react";
import { minutesOf, slotTime } from "@/lib/admin/calendar";
import { toParisInput } from "@/lib/paris-time";

/** L'heure qu'il est, posée sur le planning. Avance seule quand l'écran reste ouvert. */
export function NowLine({ now, from, to }: { now: number; from: number; to: number }) {
  const [minute, setMinute] = useState(now);
  useEffect(() => {
    const timer = setInterval(() => setMinute(minutesOf(toParisInput(new Date()))), 30_000);
    return () => clearInterval(timer);
  }, []);
  if (minute < from || minute > to) return null;
  return (
    <span aria-hidden className="plan-now" style={{ "--at": (minute - from) / (to - from) } as React.CSSProperties}>
      <span>{slotTime(minute).replace(":", " h ").replace(/^0/, "")}</span>
    </span>
  );
}
