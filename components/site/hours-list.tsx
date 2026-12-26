import { summarizeHours } from "@/lib/format";
import type { SettingsData } from "@/lib/validation";

export function HoursList({ hours }: { hours: SettingsData["hours"] }) {
  return (
    <dl className="space-y-1">
      {summarizeHours(hours).map(({ days, label }) => (
        <div key={days} className="flex flex-wrap gap-x-3">
          <dt className="font-bold">{days}</dt>
          <dd>{label}</dd>
        </div>
      ))}
    </dl>
  );
}
