import { spotCode } from "@/lib/barcode";
import type { Cabinet } from "@/lib/storage";

type Props = { cabinets: Cabinet[]; lit?: string; placing: boolean; onOpen: (number: number) => void };

/** Les armoires telles qu'elles sont au mur. L'étagère cherchée s'allume ; la toucher vaut un scan de son étiquette. */
export function Cabinets({ cabinets, lit, placing, onOpen }: Props) {
  return (
    <div className="cabinets">
      {cabinets.map(({ name, shelves }) => (
        <section key={name} aria-label={`Armoire ${name}`} className="cabinet">
          <h2>{name}</h2>
          <ul>
            {shelves.map(({ id, number, shelf, parts, photo }) => {
              const code = spotCode({ cabinet: name, shelf });
              return (
                <li key={id}>
                  <button
                    type="button"
                    data-lit={id === lit ? "" : undefined}
                    aria-label={`${placing ? "Ranger en" : "Ouvrir"} ${code}, ${parts} ${parts > 1 ? "références" : "référence"}`}
                    onClick={() => onOpen(number)}
                  >
                    <b>{code}</b>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {photo && <img src={`/admin/etageres/${photo}`} alt="" loading="lazy" />}
                    <span>{parts || "Vide"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
