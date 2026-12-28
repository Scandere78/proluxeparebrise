import type { ProductCard } from "@/lib/catalog";

type Label = Pick<ProductCard, "labelFuel" | "labelWet" | "labelNoise" | "labelNoiseDb" | "labelSnow" | "eprelId">;

/** Les couleurs officielles des classes A à E. */
const CLASS_COLOR: Record<string, string> = { A: "#00843d", B: "#5ea82f", C: "#ffd500", D: "#f39200", E: "#d7191c" };

const Grade = ({ name, value }: { name: string; value: string }) => (
  <span className="inline-flex items-center gap-1.5">
    {name}
    <b className={`grid h-6 w-7 place-items-center rounded-sm ${"CD".includes(value) ? "text-ink" : "text-white"}`} style={{ background: CLASS_COLOR[value] }}>
      {value}
    </b>
  </span>
);

/** L'étiquette européenne, à montrer près du prix de chaque pneu (règlement 2020/740). */
export function TyreLabel({ label, className = "" }: { label: Label; className?: string }) {
  const { labelFuel, labelWet, labelNoise, labelNoiseDb, labelSnow, eprelId } = label;
  if (!labelFuel && !labelWet && !labelNoiseDb) return null;
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm ${className}`}>
      {labelFuel && <Grade name="Consommation" value={labelFuel} />}
      {labelWet && <Grade name="Sol mouillé" value={labelWet} />}
      {labelNoiseDb && (
        <span>
          Bruit <b>{labelNoiseDb} dB</b>
          {labelNoise && `, classe ${labelNoise}`}
        </span>
      )}
      {labelSnow && <b>Neige 3PMSF</b>}
      {eprelId && (
        <a href={`https://eprel.ec.europa.eu/screen/product/tyres/${eprelId}`} target="_blank" rel="noreferrer" className="underline">
          Fiche européenne
        </a>
      )}
    </div>
  );
}
