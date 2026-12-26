import { Minus, Plus } from "lucide-react";

type Props = { value: number; max: number; onChange: (value: number) => void; label: string };

export function Quantity({ value, max, onChange, label }: Props) {
  const button = "grid size-12 place-items-center disabled:opacity-35 active:bg-mist";
  return (
    <div role="group" aria-label={label} className="inline-flex items-center rounded border border-[#8a93a5]">
      <button type="button" className={button} disabled={value <= 1} onClick={() => onChange(value - 1)} aria-label="Un de moins">
        <Minus aria-hidden className="size-4" />
      </button>
      <span aria-live="polite" className="min-w-8 text-center text-lg font-bold tabular-nums">
        {value}
      </span>
      <button type="button" className={button} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label="Un de plus">
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}
