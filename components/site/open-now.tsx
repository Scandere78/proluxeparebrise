"use client";

import { useSyncExternalStore } from "react";
import type { SettingsData } from "@/lib/validation";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Paris",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const spoken = (time: string) => time.replace(/^0/, "").replace(":", " h ").replace(" h 00", " h");

function everyMinute(refresh: () => void) {
  const timer = setInterval(refresh, 60_000);
  return () => clearInterval(timer);
}
const now = () => {
  const parts = Object.fromEntries(clock.formatToParts().map(({ type, value }) => [type, value]));
  return `${parts.weekday} ${parts.hour}:${parts.minute}`;
};

/** L'heure du garage, pas celle du serveur : rien ne s'affiche avant d'être dans le navigateur. */
export function OpenNow({ hours }: { hours: SettingsData["hours"] }) {
  const moment = useSyncExternalStore(everyMinute, now, () => "");
  const [day, time] = moment.split(" ");
  const slot = hours[WEEK.indexOf(day)];
  const text = !moment
    ? "\u00a0"
    : !slot || time >= slot.close
      ? "Fermé pour aujourd'hui"
      : time < slot.open
        ? `Ouvre aujourd'hui à ${spoken(slot.open)}`
        : slot.pause && time >= slot.pause.from && time < slot.pause.to
          ? `En pause, rouvre à ${spoken(slot.pause.to)}`
          : `Ouvert, jusqu'à ${spoken(slot.pause && time < slot.pause.from ? slot.pause.from : slot.close)}`;
  return <p className="title title-md">{text}</p>;
}
